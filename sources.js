window.CXSources = (() => {
  const enc = encodeURIComponent;
  const clean = (s) =>
    String(s || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  async function json(url, signal, options = {}) {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(22000)]),
      ...options,
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    return response.json();
  }
  const cross = (m) => ({
    title: clean(m.title?.[0]),
    doi: m.DOI,
    year: m.published?.["date-parts"]?.[0]?.[0],
    authors: (m.author || []).map(
      (a) => a.name || [a.family, a.given].filter(Boolean).join(", "),
    ),
    journal: m["container-title"]?.[0],
    abstract: clean(m.abstract),
    source: "Crossref",
  });
  const scholar = (m) => ({
    title: m.title,
    doi: m.externalIds?.DOI,
    year: m.year,
    authors: m.authors?.map((a) => a.name),
    journal: m.venue,
    abstract: m.abstract,
    source: "Semantic Scholar",
    url: m.url,
  });
  const alex = (m) => ({
    title: m.title,
    doi: m.doi?.replace("https://doi.org/", ""),
    year: m.publication_year,
    authors: m.authorships?.map((a) => a.author.display_name),
    journal: m.primary_location?.source?.display_name,
    source: "OpenAlex",
    url: m.id,
  });
  async function search(service, q, signal, token = "") {
    const term = enc(q),
      isDOI = /^10\.\d{4,9}\//.test(q),
      fields = "title,year,authors,venue,url,externalIds,abstract";
    const pub = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/";
    if (service === "Crossref") {
      const url = "https://api.crossref.org/works";
      const { message } = await json(
        url + (isDOI ? "/" + term : "?rows=16&query.bibliographic=" + term),
        signal,
      );
      return (isDOI ? [message] : message.items).map(cross);
    }
    if (service === "PubMed") {
      const ids = (
        await json(
          pub + "esearch.fcgi?db=pubmed&retmode=json&retmax=15&term=" + term,
          signal,
        )
      ).esearchresult.idlist;
      if (!ids.length) return [];
      await new Promise((r) => setTimeout(r, 370));
      const { result } = await json(
        pub + "esummary.fcgi?db=pubmed&retmode=json&id=" + ids.join(","),
        signal,
      );
      return ids
        .map((id) => result[id])
        .filter((m) => m?.title)
        .map((m) => ({
          title: m.title,
          authors: m.authors.map((a) => a.name),
          doi: m.articleids.find((a) => a.idtype === "doi")?.value,
          year: m.pubdate?.slice(0, 4),
          journal: m.fulljournalname,
          url: "https://pubmed.ncbi.nlm.nih.gov/" + m.uid + "/",
          source: "PubMed",
        }));
    }
    if (service === "OpenAlex") {
      const url = "https://api.openalex.org/works",
        auth = token ? "&api_key=" + enc(token) : "";
      if (isDOI) {
        const seed = await json(
          url + "/https://doi.org/" + term + "?select=id" + auth,
          signal,
        );
        return (
          await json(
            url +
              "?filter=cites:" +
              seed.id.split("/").pop() +
              "&sort=publication_date:desc&per_page=20" +
              auth,
            signal,
          )
        ).results.map(alex);
      }
      return (
        await json(url + "?search=" + term + "&per_page=20" + auth, signal)
      ).results.map(alex);
    }
    if (service === "Semantic Scholar") {
      const url = "https://api.semanticscholar.org/graph/v1/paper/";
      const res = await json(
        url +
          (isDOI
            ? "DOI:" + term + "/citations?"
            : "search?query=" + term + "&") +
          "limit=15&fields=" +
          fields,
        signal,
        token ? { headers: { "x-api-key": token } } : {},
      );
      return res.data.map((m) => m.citingPaper || m).map(scholar);
    }
    if (service === "OpenCitations") {
      if (!isDOI) throw Error("DOI");
      const rows = await json(
        "https://api.opencitations.net/index/v2/citations/doi:" + term,
        signal,
        token ? { headers: { authorization: token } } : {},
      );
      return rows
        .map((m) => ({
          doi: m.citing?.match(/doi:(10\.\S+)/i)?.[1],
          year: m.creation?.slice(0, 4),
          source: "OpenCitations",
        }))
        .filter((n) => n.doi);
    }
    return [];
  }
  async function zotero(key, record, signal) {
    const headers = { "Zotero-API-Key": key, "Zotero-API-Version": "3" };
    const root = "https://api.zotero.org/";
    const { access, userID } = await json(root + "keys/current", signal, {
      headers,
    });
    if (!access?.user?.write || !/^\d+$/.test(userID)) throw Error("access");
    const url = root + "users/" + userID + "/items";
    if (record.doi) {
      const similar = await json(
        url + "/top?q=" + enc(record.doi) + "&qmode=everything&limit=100",
        signal,
        { headers },
      );
      if (
        similar.some(
          (x) => x.data?.DOI?.toLowerCase() === record.doi.toLowerCase(),
        )
      )
        throw Error("duplicate");
    }
    const item = {
      itemType: "journalArticle",
      title: record.title,
      DOI: record.doi || "",
      date: String(record.year || ""),
      publicationTitle: record.journal || "",
      abstractNote: record.abstract || "",
      creators: (record.authors || []).map((a) => {
        const [lastName, ...rest] = a.split(", ");
        return rest.length
          ? { firstName: rest.join(", "), lastName, creatorType: "author" }
          : { name: a, creatorType: "author" };
      }),
    };
    const result = await json(url, signal, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        "Zotero-Write-Token": crypto.randomUUID().replaceAll("-", ""),
      },
      body: JSON.stringify([item]),
    });
    if (!result.successful?.[0]) throw Error("write");
    return result.successful[0].key;
  }
  // Only use records matching the requested DOI for automatic enrichment.
  async function enrich(doi, signal, blocked) {
    for (const service of ["Semantic Scholar", "OpenCitations"]) {
      if (blocked.has(service) || signal.aborted) continue;
      try {
        if (service === "Semantic Scholar") {
          const m = await json(
            "https://api.semanticscholar.org/graph/v1/paper/DOI:" +
              enc(doi) +
              "?fields=title,authors,year,venue,abstract,externalIds,references.externalIds",
            signal,
          );
          if (m.externalIds?.DOI?.toLowerCase() !== doi) continue;
          const refs = (m.references || [])
            .map((x) => x.externalIds?.DOI?.toLowerCase())
            .filter(Boolean);
          if (refs.length) return { refs, source: service, meta: scholar(m) };
        } else {
          const data = await json(
            "https://api.opencitations.net/index/v2/references/doi:" + enc(doi),
            signal,
          );
          const refs = data
            .map((x) => x.cited?.match(/doi:(10\.\S+)/i)?.[1]?.toLowerCase())
            .filter(Boolean);
          if (refs.length) return { refs, source: service };
        }
      } catch (e) {
        if (!/404/.test(e.message)) blocked.add(service);
      }
    }
    return null;
  }
  return { search, zotero, enrich, cross };
})();
