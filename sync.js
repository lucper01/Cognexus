window.CXSync = function (B) {
  "use strict";
  const interval = 900000,
    stamp = "cognexus.sync32",
    $ = (id) => document.getElementById(id);
  const tr = (a, b) => (document.documentElement.lang === "en" ? b : a);
  let current = null,
    timer,
    notice = "",
    stale = false,
    remembered = false,
    db;
  const info = () => B.state().project.zSync || {};
  const flag = () => localStorage.getItem(stamp);
  const active = () => remembered && !!flag() && flag() === info().binding;
  const dialog = document.createElement("dialog");
  dialog.id = "zSyncPanel";
  dialog.className = "dialog";
  document.body.append(dialog);
  const label = () =>
    info().checked
      ? new Date(info().checked).toLocaleString(document.documentElement.lang, {
          dateStyle: "short",
          timeStyle: "short",
        })
      : "—";
  function render() {
    const b = document.querySelector("#cxHead [data-a=zot]");
    if (b) {
      b.textContent = current
        ? "↻ Zotero"
        : notice
          ? "! Zotero"
          : active()
            ? "✓ Zotero"
            : "＋ Zotero";
      b.title = notice || label();
    }
    if ($("zSyncStatus"))
      $("zSyncStatus").textContent =
        notice || tr("Dernière vérification · ", "Last checked · ") + label();
  }
  function report(s) {
    notice = s;
    render();
  }
  function open() {
    const entry = info(),
      archive = Array.isArray(B.state().project.zArchive)
        ? B.state().project.zArchive
        : [];
    if (!entry.user && !current && !archive.length) return B.form();
    const count = Number(entry.added?.length) || 0;
    dialog.innerHTML = `<div class="picker"><div class="dialog-header"><h2>Zotero</h2><button class="icon-button" id="zClose">×</button></div>
 <strong id="zSyncStatus" role="status"></strong>
 <small>${active() ? tr("Synchronisation à l’ouverture et toutes les 15 minutes tant que Cognexus est ouvert.", "Sync on startup and every 15 minutes while open.") : tr("Synchronisation manuelle", "Manual sync")}</small>
 <small>${entry.initial ? tr("Import initial", "Initial import") + " · " + Number(entry.initial) : tr("Derniers changements", "Latest changes") + " · " + tr("Ajouts", "Added") + " " + count + " · " + tr("Modifications", "Updates") + " " + (Number(entry.changed) || 0) + " · " + tr("Retraits", "Removed") + " " + (Number(entry.deleted) || 0)}</small>
 ${count ? "<details><summary>" + tr("Nouvelles références · cercles dorés", "New references · gold rings") + '</summary><div id="zNew"></div></details>' : ""}
 <button class="button primary" id="zNow">${tr("Synchroniser maintenant", "Sync now")}</button>
 <button class="button" id="zConfigure">${tr("Configurer la synchronisation", "Configure sync")}</button>
 ${active() ? `<button class="button" id="zForget">${tr("Désactiver et oublier la clé", "Disable and forget key")}</button>` : ""}
 <details><summary>${tr("Archives locales", "Local archive")} · ${archive.length}</summary><div id="zArchive"></div></details></div>`;
    if (count) {
      const ids = new Set(entry.added);
      for (const n of B.state().nodes)
        if (ids.has(n.id)) {
          const btn = document.createElement("button");
          btn.className = "button";
          btn.style.cssText =
            "display:block;width:100%;text-align:left;white-space:normal;height:auto;margin:6px 0";
          btn.textContent = n.title;
          btn.onclick = () => {
            dialog.close();
            B.select(n.id);
          };
          $("zNew").append(btn);
        }
    }
    for (const n of archive) {
      const p = document.createElement("details"),
        head = document.createElement("summary"),
        text = document.createElement("div");
      head.textContent = n.title;
      text.style.whiteSpace = "pre-wrap";
      text.textContent = [
        n.reference,
        n.summary,
        n.notes,
        ...Object.entries(n.review || {})
          .filter(([k, v]) => v && k !== "notes" && k !== "status")
          .map(([k, v]) => k + " · " + v),
      ]
        .filter(Boolean)
        .join("\n\n");
      p.append(head, text);
      $("zArchive").append(p);
    }
    $("zClose").onclick = () => dialog.close();
    $("zNow").disabled = $("zConfigure").disabled = !!current;
    $("zNow").onclick = () => {
      dialog.close();
      active() ? run(null, true) : B.form();
    };
    $("zConfigure").onclick = () => {
      dialog.close();
      B.form();
    };
    if ($("zForget"))
      $("zForget").onclick = async () => {
        await forget();
        open();
      };
    render();
    if (!dialog.open) dialog.showModal();
  }
  async function vault(op, value) {
    if (!db)
      db = await new Promise((ok, fail) => {
        const req = indexedDB.open("cognexus-sync32", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("device");
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
    return new Promise((ok, fail) => {
      const tx = db.transaction(
          "device",
          op === "get" ? "readonly" : "readwrite",
        ),
        s = tx.objectStore("device");
      const r = op === "put" ? s.put(value, "zotero") : s[op]("zotero");
      tx.oncomplete = () => ok(r.result);
      tx.onabort = () => fail(tx.error);
    });
  }
  async function store(key, binding, user) {
    const cipher = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      cipher,
      new TextEncoder().encode(key),
    );
    await vault("put", { data, iv, cipher, binding, user });
    localStorage.setItem(stamp, binding);
    remembered = true;
  }
  async function recover() {
    const x = await vault("get");
    if (!x || !active() || x.binding !== flag() || x.user !== info().user)
      throw Error("vault");
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: x.iv },
        x.cipher,
        x.data,
      ),
    );
  }
  async function forget() {
    current?.abort();
    clearTimeout(timer);
    remembered = false;
    localStorage.removeItem("cognexus.checked32." + flag());
    localStorage.removeItem(stamp);
    report("");
    try {
      await vault("delete");
    } catch {
      report(tr("Stockage local inaccessible", "Local storage unavailable"));
    }
  }
  function schedule(delay = interval) {
    clearTimeout(timer);
    if (active() && !stale) timer = setTimeout(() => run(), delay);
  }
  function busy() {
    return (
      !!document.querySelector(
        "dialog[open]:not(#zSyncPanel),#inspector.open",
      ) || !document.body.classList.contains("cx-active")
    );
  }
  async function snapshot(key, signal, previous, progress) {
    const headers = { "Zotero-API-Key": key, "Zotero-API-Version": "3" };
    let version;
    async function get(path, check = false, retries = 2) {
      const res = await fetch("https://api.zotero.org/" + path, {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if ([429, 503].includes(res.status) && retries > 0) {
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            1000 * (Number(res.headers.get("Retry-After")) || 5),
          ),
        );
        return get(path, check, retries - 1);
      }
      if (!res.ok)
        throw Error([401, 403].includes(res.status) ? "access" : "network");
      if (check) {
        const v = res.headers.get("Last-Modified-Version");
        if (version !== undefined && version !== v) throw Error("race");
        version = v;
      }
      const data = await res.json(),
        delay = Number(res.headers.get("Backoff"));
      if (delay > 0)
        await new Promise((resolve) => setTimeout(resolve, delay * 1000));
      return { data, total: res.headers.get("Total-Results") };
    }
    const { userID, access } = (await get("keys/current")).data;
    if (
      !/^\d+$/.test(userID) ||
      !access?.user?.library ||
      (previous && previous.user !== userID)
    )
      throw Error("access");
    async function pages(path) {
      const all = [],
        keys = new Set();
      for (;;) {
        const { data, total } = await get(
          "users/" +
            userID +
            "/" +
            path +
            "?limit=100&start=" +
            all.length +
            "&include=data",
          true,
        );
        if (!Array.isArray(data)) throw Error("network");
        if (previous && version && previous.version === version) return null;
        for (const { data: r } of data) {
          if (
            !r?.key ||
            keys.has(r.key) ||
            (path === "items/top" && !r.itemType)
          )
            throw Error("network");
          keys.add(r.key);
          all.push(r);
        }
        progress(
          (path === "collections" ? "Collections" : "Documents") +
            " · " +
            all.length,
        );
        if (data.length < 100) {
          if (total !== null && Number(total) !== all.length)
            throw Error("race");
          return all;
        }
      }
    }
    const collections = await pages("collections");
    if (!collections) return null;
    const records = await pages("items/top");
    return { userID, collections, records, version };
  }
  async function run(options = null, manual = false) {
    if (current) {
      options?.progress(tr("Synchronisation en cours", "Sync in progress"));
      return;
    }
    if (stale) {
      alert(notice);
      return;
    }
    if (!options && !active()) return;
    if (!options && !manual && busy()) return schedule(30000);
    const ctrl = (current = new AbortController()),
      signal = ctrl.signal;
    const msg = (s) => {
      report(s);
      options?.progress(s);
    };
    let retry = false;
    try {
      msg(tr("Connexion à Zotero…", "Connecting to Zotero…"));
      const key = options?.key || (await recover()),
        prev = info();
      let snap;
      try {
        snap = await snapshot(key, signal, options ? null : prev, msg);
      } catch (e) {
        if (e.message !== "race") throw e;
        snap = await snapshot(key, signal, null, msg);
      }
      signal.throwIfAborted();
      if (stale || (!options && busy())) {
        retry = true;
        report("");
        return;
      }
      const base = B.state(),
        next = snap
          ? B.merge(base, snap.userID, snap.collections, snap.records)
          : structuredClone(base);
      const binding = options
        ? options.remember
          ? crypto.randomUUID()
          : null
        : prev.binding;
      const meta = (next.project.zSync = {
        ...(snap ? next.project.zSync : prev),
        binding,
        user: snap?.userID ?? prev.user,
        version: snap?.version ?? prev.version,
        checked: Date.now(),
        net: options?.net ?? prev.net,
        extra: options?.extra ?? prev.extra,
      });
      if (snap && !snap.version) meta.version = null;
      if (options) {
        remembered = false;
        localStorage.removeItem("cognexus.checked32." + flag());
        localStorage.removeItem(stamp);
        if (binding) {
          await store(key, binding, meta.user);
          if (signal.aborted) await forget();
        } else await vault("delete").catch(() => {});
      }
      signal.throwIfAborted();
      if (!snap && !manual && !options) {
        // A version check alone must not replace the project or close a reading sheet.
        info().checked = meta.checked;
        localStorage.setItem(
          "cognexus.checked32." + binding,
          String(meta.checked),
        );
      } else await B.commit(next, !!snap);
      options?.done();
      report("");
      if (meta.net) {
        const targets = next.nodes.filter(
          (n) => B.isArticle(n) && n.zUser === meta.user && n.zPending,
        );
        if (targets.length) {
          msg(tr("Mise à jour des références…", "Updating references…"));
          const result = await B.enrich(targets, meta, signal, msg);
          signal.throwIfAborted();
          if (stale) return;
          while (
            document.querySelector(
              "dialog[open]:not(#zSyncPanel),#inspector.open",
            )
          ) {
            await new Promise((resolve) => setTimeout(resolve, 750));
            signal.throwIfAborted();
          }
          if (result.data.size) {
            const merged = structuredClone(B.state());
            for (const n of merged.nodes) {
              if (!n.zPending || n.zUser !== meta.user) continue;
              const doi = B.doi(n),
                r = result.data.get(doi);
              if (!r) continue;
              n.bibliography = {
                doi,
                refs: r.refs,
                source: r.source || "Crossref",
                at: r.at,
              };
              if (!n.summary && r.meta?.abstract) {
                n.summary = r.meta.abstract;
                n.abstractSource = r.meta.source;
              }
              n.journal ||= r.meta?.journal || "";
              n.zYear ||= r.meta?.year || "";
              if (!n.zAuthors?.length) n.zAuthors = r.meta?.authors || [];
              delete n.zPending;
            }
            await B.commit(merged, true);
          }
          report(
            result.failed
              ? tr(
                  "Bibliographies partielles · nouvelle tentative au prochain passage",
                  "Partial references · retry on next sync",
                )
              : "",
          );
        }
      }
    } catch (e) {
      if (!signal.aborted) {
        const m =
          e.message === "access"
            ? tr(
                "Clé ou accès refusé. Vérifie la clé Zotero.",
                "Check your Zotero key and permissions.",
              )
            : e.message === "vault"
              ? tr("Renseigne à nouveau ta clé.", "Enter your key again.")
              : tr(
                  "Synchronisation interrompue. Réessaie après vérification de la connexion et du stockage.",
                  "Sync interrupted. Check connection and storage.",
                );
        msg(m);
        if (options) throw e;
      }
    } finally {
      current = null;
      render();
      if (dialog.open) open();
      schedule(retry ? 30000 : interval);
    }
  }
  function wake() {
    if (active() && !current && Date.now() - info().checked >= interval) run();
  }
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });
  window.addEventListener("storage", (e) => {
    if (
      [stamp, "cognexus.project.v1", "cognexus.revision32", null].includes(
        e.key,
      )
    ) {
      stale = true;
      current?.abort();
      report(
        tr(
          "Projet modifié ailleurs. Recharge la page.",
          "Project changed elsewhere. Reload.",
        ),
      );
    }
  });
  remembered = !!flag();
  if (active())
    info().checked = Math.max(
      info().checked || 0,
      Number(localStorage.getItem("cognexus.checked32." + flag())) || 0,
    );
  setTimeout(() => {
    render();
    if (active()) run();
  }, 100);
  return { open, run, forget, render, cancel: () => current?.abort(), active };
};
