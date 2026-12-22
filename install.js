(() => {
  const display = matchMedia("(display-mode: standalone)");
  const ios =
    /iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mac = /Mac/.test(navigator.platform) && !ios;
  const android = navigator.userAgent.includes("Android");
  let promptEvent,
    installed = false,
    running = false;
  const standalone = () =>
    installed || display.matches || navigator.standalone === true;
  const t = (fr, en) => (document.documentElement.lang === "en" ? en : fr);

  function refresh() {
    document
      .querySelectorAll('#installBtn,[data-a="install"]')
      .forEach((button) => {
        button.hidden = standalone();
        button.disabled = running;
      });
    const retry = document.getElementById("pwaRetry");
    if (retry) retry.hidden = !promptEvent || standalone();
  }

  function guide() {
    const d = document.getElementById("pwaGuide");
    let steps;
    if (ios) {
      steps = [
        t("Ouvre Cognexus dans Safari.", "Open Cognexus in Safari."),
        t(
          "Choisis Partager, puis Sur l’écran d’accueil.",
          "Choose Share, then Add to Home Screen.",
        ),
        t(
          "Active « Ouvrir comme app web » si proposé, puis choisis Ajouter.",
          "Enable Open as Web App if offered, then tap Add.",
        ),
      ];
    } else if (android) {
      steps = [
        t("Ouvre cette page dans Chrome.", "Open this page in Chrome."),
        t(
          "Dans le menu ⋮, choisis Ajouter à l’écran d’accueil ou Installer l’application.",
          "In the ⋮ menu, choose Add to Home screen or Install app.",
        ),
        t("Choisis Installer, puis confirme.", "Choose Install and confirm."),
      ];
    } else {
      steps = [
        t(
          "Ouvre Cognexus dans Chrome ou Edge.",
          "Open Cognexus in Chrome or Edge.",
        ),
        t(
          "Choisis l’icône d’installation dans la barre d’adresse ou la commande d’installation dans le menu du navigateur.",
          "Select the install icon in the address bar or use the install option in the browser menu.",
        ),
        t(
          "Confirme l’installation de Cognexus.",
          "Confirm installation of Cognexus.",
        ),
      ];
      if (mac)
        steps.unshift(
          t(
            "Avec Safari, choisis Fichier → Ajouter au Dock. Sinon, suis les étapes ci-dessous.",
            "In Safari, choose File → Add to Dock. Otherwise, follow the steps below.",
          ),
        );
    }
    d.querySelector("h2").textContent = t(
      "Installer Cognexus",
      "Install Cognexus",
    );
    d.querySelector("ol").replaceChildren(
      ...steps.map((step) => {
        const row = document.createElement("li");
        row.textContent = step;
        return row;
      }),
    );
    d.querySelector("small").textContent = t(
      "Si la commande est absente, vérifie que Cognexus n’est pas déjà installé et utilise une fenêtre de navigation normale.",
      "If the command is missing, check whether Cognexus is already installed and use a regular browser window.",
    );
    const retry = document.getElementById("pwaRetry");
    retry.textContent = t("Installer maintenant", "Install now");
    retry.onclick = () => {
      d.close();
      install();
    };
    d.querySelector("button").onclick = () => d.close();
    d.querySelector("button").ariaLabel = t("Fermer", "Close");
    refresh();
    if (!d.open) d.showModal();
  }

  async function install() {
    if (standalone() || running) return;
    if (!promptEvent) return guide();
    const event = promptEvent;
    promptEvent = null;
    running = true;
    refresh();
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice?.outcome === "accepted") installed = true;
    } catch {
      guide();
    } finally {
      running = false;
      refresh();
    }
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event;
    installed = false;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    promptEvent = null;
    document.getElementById("pwaGuide")?.close();
    refresh();
  });
  window.addEventListener("pageshow", refresh);
  display.addEventListener?.("change", refresh);
  window.CXInstall = { install, refresh };
})();
