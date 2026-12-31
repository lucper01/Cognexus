# Cognexus 10.0 · Bêta

Cognexus relie des idées, des documents et des publications sur une carte interactive. Créez une carte sans compte ou connectez une bibliothèque Zotero. L’interface est disponible en français et en anglais.

## Essayer la bêta

[Télécharger la branche complète](https://github.com/lucper01/Cognexus/archive/refs/heads/cognexus-10-beta.zip). Extrayez le dossier et ouvrez `index.html`. Pour l’installation hors connexion et les fonctions qui nécessitent un serveur local, exécutez `python -m http.server 8000 --bind 127.0.0.1` dans le dossier, puis ouvrez [Cognexus en local](http://127.0.0.1:8000/). Le stockage du navigateur dépend de l’adresse utilisée. Exportez votre projet avant de changer d’adresse.

Dans **Créer une carte**, essayez Arts, Jardin ou Ville, ou saisissez une idée par ligne. Le titre suffit. Des mots-clés partagés aident à relier des éléments dont les titres sont différents.

```text
Gare | train, bus
Centre | bus, vélo
Parc | vélo, marche
Université | train, vélo
```

Le format complet est `Titre | mots-clés | auteur | année`. Les fichiers TXT, CSV, TSV, RIS et BibTeX sont acceptés par cet import jusqu’à 10 Mo. Utilisez une colonne titre ou title en CSV. La prévisualisation indique les ajouts disponibles. L’import complète le projet local et quitte la démonstration. La comparaison des doublons repose sur le DOI lorsqu’il est disponible, sinon sur les champs de la notice.

**Partager l’outil** envoie uniquement un lien. La carte et les données locales restent sur l’appareil. Les exports de projet, eux, contiennent vos notes et vos réglages. Vérifiez-les avant toute transmission.

## Comparer les cartes

Galaxie reste la vue initiale. **Comparer les cartes** propose six dispositions supplémentaires et un filtre par type de relation. Sélectionnez une référence avant d’ouvrir Orbites pour la placer au centre. Les distances y correspondent au nombre de liens parcourus sans tenir compte de leur direction. La vue Citations reste adaptée aux relations orientées.

![Six dispositions sur les 72 références de démonstration](atlas-preview.svg)

Les aperçus affichent jusqu’à 600 éléments par page et 3 000 traits. La carte ouverte utilise la sélection complète. La couleur des aperçus correspond aux communautés calculées sur le réseau général. Les filtres de liens s’appliquent à Galaxie et aux six nouvelles vues. Une vue mémorisée conserve les identifiants visibles, la disposition, le filtre de relation et la sélection centrale. Les contenus et les scores sont recalculés à la réouverture.

## Atelier

- **Découverte** repère les DOI cités absents du projet. Le classement combine fréquence locale et nombre de groupes citants. Les nœuds translucides sont des suggestions. La résolution par Crossref transmet le DOI sélectionné. L’ajout à Zotero exige une confirmation et une clé autorisée.
- **Comparaison** affiche les champs et les sources PaperDNA des rapports inclus dans la revue active, ainsi que les comparaisons renseignées dans DebateMap. Une case vide indique une information à documenter.
- **Sélection** produit un diagramme simplifié inspiré de PRISMA et un journal en CSV. Les codes 0 à 8 correspondent respectivement à titre, résumé, texte intégral, inclusion, doublon, exclusion au titre, exclusion au résumé, exclusion au texte intégral et texte non obtenu. Les rapports multiples d’une étude restent distincts.
- **Effets** exporte les estimations, erreurs standards et variances avec l’identifiant d’étude et la provenance. Contrôlez les unités, les dépendances et la direction des effets avant toute estimation combinée.
- **Rédaction** associe les paragraphes aux notices incluses et impose un emplacement dans la source. Vérifiez chaque assertion. Le document Word est une trame de travail. L’archive comprend Quarto, LaTeX pour XeLaTeX, BibTeX et la table de provenance. Contrôlez les métadonnées et le style de citation avant publication.
- **Veille** conserve les recherches localement. Une actualisation interroge Crossref sur les 40 notices les plus récentes de la requête. L’activation quotidienne est propre au navigateur. Elle requiert une application ouverte et visible, avec une connexion. La liste est limitée à 120 résultats par requête et 3 000 DOI déjà vus. La couverture dépend de Crossref.

## Vérifier la branche

Exécutez `node tests/atlas.cjs`, `node tests/session.cjs` et `node tests/cache.cjs` avec Node 22 ou supérieur. Ces tests exercent les calculs, les contrôleurs avec une interface simulée et la stratégie du cache. Le scénario Playwright distinct `tests/browser.cjs` nécessite Chromium et un serveur local sur le port 8765. La planche comparative se régénère avec `node tests/preview.cjs`.


## Cognexus Bridge

Dans **Connexions**, les exports portent sur la vue active, la bibliothèque, une revue ou l’article ouvert depuis la galaxie. Les échanges avec un coffre utilisent toujours la bibliothèque complète. Le mode démo propose uniquement les téléchargements. Importer des références ou connecter Zotero pour utiliser ses propres données.

### Créer un coffre

1. Choisir le périmètre et télécharger **Coffre ZIP**.
2. Extraire le dossier `Cognexus` à la racine d’un coffre vide. Éviter d’écraser un coffre existant avec le ZIP.
3. Ouvrir `Cognexus/00 Accueil.md`. Les notes de publications ont un nom stable dérivé de leur identifiant interne. Le titre reste disponible dans leurs propriétés et dans les liens.
4. Activer les modules principaux Canvas et Bases dans Obsidian pour ouvrir `Galaxie.canvas` et `Publications.base`. Conserver les chemins d’origine. Les liens sans flèche indiquent les proximités calculées. Les flèches indiquent les citations identifiées dans le corpus.

Les sections dépendent des données disponibles. Les concepts incluent des termes calculés. Les relations théoriques et controverses proviennent des saisies validées dans les revues. Les PDF et les clés de connexion ne sont pas inclus dans le coffre. Les exports contiennent des notes et peuvent inclure des extraits de publications. Vérifier le contenu avant de diffuser un fichier.

### Synchroniser par dossier

Sur navigateur compatible avec la sélection de répertoires en écriture, choisir la racine du coffre puis vérifier les changements avant de les appliquer. Le navigateur demande l’accès au dossier. Cognexus utilise uniquement les chemins prévus sous `Cognexus/`. La déconnexion oublie le dossier dans la session. Les autorisations du site se gèrent dans le navigateur.

L’option automatique fonctionne pendant la session ouverte après un recalcul du réseau, par exemple après une synchronisation Zotero. Elle ignore les fichiers protégés, conflits et retours en attente. Pour récupérer les notes personnelles modifiées dans Obsidian, utiliser **Prévisualiser** et valider la sélection. Aucun serveur ne surveille le coffre quand Cognexus est fermé.

### Installer l’extension

1. Dans **Connexions**, télécharger **Extension 6.2** et décompresser le dossier `cognexus-bridge` dans `.obsidian/plugins/`. Vérifier que `main.js` et `manifest.json` sont directement dans `.obsidian/plugins/cognexus-bridge/`.
2. Dans Obsidian, activer Cognexus Bridge dans les extensions communautaires. Le code est disponible dans [le dépôt](./cognexus-bridge). Utiliser exclusivement des paquets de confiance.
3. Dans Cognexus, télécharger **Paquet complet**. Dans la palette de commandes d’Obsidian, lancer **Cognexus Bridge · Importer un paquet et prévisualiser**, sélectionner le JSON puis vérifier et appliquer les changements.
4. Écrire sous **Notes personnelles** à la fin d’une publication. Depuis la palette, choisir **Exporter les notes vers Cognexus**. Charger le fichier `Cognexus/Retour-….json` dans **Lire le retour** puis valider les notes à intégrer aux fiches de lecture.
5. Renvoyer un paquet actualisé pour confirmer le nouvel état commun. La commande **Historique des échanges** liste les dernières opérations du plugin.

Un coffre lié correspond à un projet. Pour changer d’appareil, restaurer le projet JSON Cognexus déjà lié afin de conserver les identifiants. Le plugin utilise un échange manuel de fichiers et fonctionne sans serveur local. La disponibilité du sélecteur de fichiers dépend du système.

### Conflits et conservation

Les champs générés, les propriétés et le marqueur de synchronisation doivent rester intacts. Toute modification de ces zones protège le fichier contre sa réécriture. Les ajouts personnels sous le dernier titre sont comparés à la dernière version commune par empreinte SHA-256. Si les deux versions changent, l’aperçu permet de les comparer. Dans l’extension, remplacer la version locale nécessite une sélection explicite. Les fichiers supprimés du corpus ne sont jamais effacés du coffre. Un déplacement manuel peut conduire à une nouvelle fiche au chemin d’origine. En cas d’interruption, relancer la prévisualisation. Conserver une sauvegarde indépendante du coffre avant un premier échange.

### Autres connexions

Zotero conserve sa synchronisation existante. Les autres passerelles fonctionnent par fichiers. Notion reçoit un CSV, Overleaf un BibTeX, Quarto un ZIP avec document et bibliographie, Logseq un dossier de pages Markdown. Le bouton Google Drive télécharge une sauvegarde JSON complète à déposer manuellement. Aucun accès aux comptes de ces services n’est demandé.

Les tests `node bridge.test.cjs` et `node research.test.cjs` utilisent des données synthétiques et des interfaces simulées sous Node 22 ou supérieur.

## Réaliser une revue

Ouvrir **EvidenceFlow** et ajouter les références de la vue actuelle, de la bibliothèque ou d’une recherche. Le bouton **＋ PaperDNA** d’une fiche ajoute la référence à la revue active. Le bouton **＋ Revue** ouvre un corpus indépendant. Les données de démonstration sont séparées de la bibliothèque personnelle.

- **EvidenceFlow** conserve les critères, les décisions datées et les motifs. Vérifier les doublons proposés par titre ou DOI. Le flux imprimable dans **Synthèse** compte les notices du corpus après import. Plusieurs articles peuvent décrire une même étude. Ce flux simplifié ne couvre pas toutes les rubriques PRISMA 2020.
- **PaperDNA** juxtapose les extractions par groupes de huit publications. Inscrire les extraits et pages dans la colonne de droite.
- **DebateMap** relie deux articles pour une hypothèse avec un type de relation et une justification.
- **RepliCheck** documente dix critères de transparence. Le compteur indique le nombre de critères renseignés.
- **TheoryTree** regroupe les références par année, concept ou école. Les citations sont calculées à partir des DOI disponibles. Les filiations sont renseignées par le lecteur.
- **Synthèse** exporte le corpus ou les inclusions en XLSX, DOCX et CSV. La sauvegarde JSON du projet inclut les textes collés et les revues. Conserver cette sauvegarde avant toute réinitialisation. La synchronisation Zotero concerne les notices. Les décisions restent locales.

Dans EvidenceFlow, **Importer dans la bibliothèque** accepte RIS, BibTeX courant et CSV UTF-8 avec en-têtes title, author, year, doi, abstract. Ce parcours conserve les doublons pour examen. Les macros LaTeX complexes ne sont pas interprétées.

### Assistance facultative

Le mode Standard fonctionne sans modèle. Coller un texte dans la fiche ou utiliser le résumé disponible. Choisir Ollama local ou une URL HTTPS compatible avec Chat Completions, indiquer le modèle puis confirmer chaque envoi. Le serveur doit accepter les requêtes provenant du site. La clé reste temporaire. Utiliser uniquement un serveur de confiance et des textes dont le partage est autorisé. Les propositions doivent être vérifiées et reportées manuellement. Les fichiers PDF joints dans Zotero ne sont pas lus automatiquement.

Les tests de logique s’exécutent avec `node research.test.cjs` sous Node 22 ou supérieur.

## Installer Cognexus sur mobile ou ordinateur

Ouvrir [Cognexus](https://lucper01.github.io/Cognexus/) dans un navigateur puis sélectionner **Installer** dans la barre supérieure ou **Installer Cognexus** dans le menu **•••**. Si le navigateur ne propose pas de fenêtre native, un guide indique les étapes adaptées à l’appareil.

Après un premier chargement complet en ligne, la carte, les fiches et les données locales restent consultables hors connexion. La synchronisation Zotero et les recherches externes nécessitent un accès réseau. Une installation sur un autre appareil possède son propre stockage. Exporter le projet JSON pour transférer les notes personnelles.

## Galaxie sans configuration disciplinaire

La carte est générée dès l’import, puis recalculée après les changements de la bibliothèque. Les publications, livres, chapitres, thèses, rapports et autres types documentaires pris en charge peuvent être rapprochés entre dossiers. Le filtre **Articles uniquement** permet de restreindre la carte.

Le moteur examine les titres, résumés, mots-clés, auteurs et bibliographies disponibles. Il mesure la fréquence des termes dans le corpus, privilégie ceux des titres et tient compte des expressions communes. Les correspondances textuelles montrent les principaux termes partagés dans **Pourquoi ce lien ?**. La pondération des méthodes prédéfinies vaut zéro par défaut. Les communautés sont calculées sans liste de disciplines à sélectionner. Le filtre **Termes du corpus** est construit à partir des données locales.

La proximité lexicale ne traduit pas automatiquement les textes et ne reconnaît pas systématiquement les synonymes. Une référence insuffisamment documentée peut rester isolée. Les relations textuelles ne sont pas comptées comme citations.

Pour commencer sans Zotero, choisir **••• → Importer une bibliographie RIS**. L’import ajoute les notices titrées, ignore les doublons détectés et recalcule la carte localement. Les références provenant de fichiers RIS ne sont pas synchronisées avec Zotero.

## Première carte avec Zotero

1. Ouvrir **Zotero**, puis créer une clé personnelle autorisant la lecture de la bibliothèque.
2. Coller la clé et choisir les sources à interroger. Crossref reçoit les DOI si la vérification est cochée. La seconde option autorise le recours à Semantic Scholar et OpenCitations quand Crossref ne renvoie aucune référence.
3. Sélectionner **Générer mon univers scientifique**. Les articles non classés apparaissent sur la carte globale. Les dossiers, pièces jointes et notes restent distincts des articles.
4. Dans **Filtres**, choisir des dossiers, leurs sous-dossiers, une période, une méthode, une communauté ou un statut de lecture. **Tout voir** rétablit la carte globale.

Un projet vide affiche une démo en lecture seule de 72 notices issues de [SenseAtlas](https://github.com/lucper01/SenseAtlas), dont 54 avec des références DOI récupérées auprès de Crossref. Ces notices restent séparées du projet. Après réinitialisation, la démo réapparaît.

## Synchronisation Zotero

Dans **Zotero**, cocher **Mémoriser la clé sur cet appareil** et valider l’import pour activer la synchronisation automatique. Après un premier import, ce réglage se trouve sous **Zotero → Configurer la synchronisation**. Utiliser une clé de lecture seule sur un appareil de confiance. La clé est chiffrée dans IndexedDB avec une clé locale non exportable. Un script exécuté sur la même origine web pourrait utiliser cette clé locale. La mémorisation reste facultative et propre au profil du navigateur.

- Cognexus vérifie la bibliothèque personnelle en ligne à l’ouverture, puis toutes les 15 minutes. Un contrôle peut être différé pendant la rédaction, dans l’éditeur avancé ou si le navigateur suspend l’onglet. Une vérification est relancée au retour dans l’onglet si l’intervalle est dépassé.
- **Synchroniser maintenant** lance une vérification immédiate. En mode manuel, saisir à nouveau la clé. Le panneau indique la dernière vérification, les changements et les nouveaux articles entourés de doré sur la carte.
- Les notices, les dossiers et les appartenances sont actualisés à partir de Zotero. Les notes personnelles, les statuts de lecture et les arguments restent dans Cognexus. Les notes et annotations propres à Zotero se chargent séparément depuis une fiche. Les articles retirés rejoignent les archives locales, restent citables dans les manuscrits existants et retrouvent leurs notes si la même notice est restaurée.
- La récupération des références suit les options de l’import. Les DOI en attente sont traités lors des synchronisations. Les rapprochements et les communautés sont recalculés. Les scores SPECTER facultatifs nécessitent un nouveau calcul local après modification du corpus.
- **Désactiver et oublier la clé** coupe la synchronisation sur cet appareil. La réinitialisation et le remplacement du projet déconnectent également le compte. La synchronisation lit Zotero sans écrire dedans. Seule la commande explicite d’ajout depuis Découvrir peut créer une notice distante.

## Explorer et interpréter

- **Galaxie** affiche le corpus. Un clic sur un article donne accès aux références disponibles et au détail des scores. Le zoom, le déplacement tactile et la minicarte permettent de naviguer.
- **Autour d’un article** affiche son voisinage immédiat. **Communautés** sépare les groupes détectés par Louvain et affiche leurs termes les plus caractéristiques.
- **Chronologie** classe les publications par année. **Citations** suit les liens directs sur trois niveaux dans les deux sens. La flèche va de l’article citant vers l’article cité.
- **Auteurs** montre les collaborations. Les liens de coauteurs sont omis pour les équipes de plus de 50 auteurs. **Matrice** affiche jusqu’à 35 articles fortement connectés. **Dossiers** montre l’arborescence et les effectifs directement classés.
- **Indicateurs** présente la couverture bibliographique, les citations locales, les années, les auteurs, les revues, les méthodes repérées, les doublons potentiels et les champs manquants.
- **Découvrir** classe les DOI externes par fréquence et nombre de communautés. Une recherche explicite peut interroger Crossref, OpenAlex, Semantic Scholar, OpenCitations ou PubMed selon la requête. En mode Auto, aucune clé facultative de fournisseur n’est transmise. Les quotas, le navigateur et la couverture des bases peuvent limiter les résultats. Un ajout direct à Zotero nécessite une confirmation et une clé autorisant l’écriture.

Les poids sont modifiables dans **Réglages**. Le score additionne les contributions pondérées des citations, des références communes, des co-citations, des auteurs, des mots-clés, des méthodes, du texte, des liens explicites et éventuellement de SPECTER. Les recouvrements sont normalisés par la moyenne géométrique des tailles des ensembles. La proximité temporelle peut renforcer un lien existant. Les textes sont comparés par cosinus TF-IDF sur un ensemble de candidats présélectionnés. Les liens les mieux classés pour chaque article sont conservés, ainsi que les citations et relations explicites activées.

La distance graphique est indicative. Les communautés dépendent des paramètres et des informations disponibles. Les citations, le partage de références et la proximité de vocabulaire ont des significations distinctes. Une bibliographie absente peut résulter de données indisponibles.

## Lecture et rédaction

La fiche conserve le résumé d’origine, les extraits détectés par expressions régulières et les commentaires personnels. Vérifier les extraits dans le texte intégral. La traduction locale dépend de la prise en charge de Translator par le navigateur. Les notes et annotations Zotero peuvent être chargées à la demande puis enregistrées sur la fiche.

Les nouveaux projets proposent un premier espace de rédaction générique. Les espaces déjà enregistrés sont conservés. Créer d’autres espaces, associer des arguments à des articles, indiquer leur rôle et modifier l’ordre des paragraphes. Pour Quarto, télécharger **Quarto** et **CSL JSON** dans le même répertoire en conservant les noms proposés. **Zotero RIS** permet de transférer les notices. Vérifier les métadonnées avant publication.

Le menu **•••** donne accès à l’éditeur avancé, aux sauvegardes JSON et à la réinitialisation. L’éditeur historique et certains dialogues restent en français. Les cartes sont exportables en SVG et PNG. Le PDF utilise l’impression du navigateur.

## Similarité sémantique facultative

Exporter le projet JSON. Avec Python 3.12 dans un environnement dédié, exécuter les commandes suivantes.

```sh
python -m pip install torch "transformers>=4.57,<5" safetensors
python specter.py projet.cognexus.json
```

Le premier lancement télécharge les poids SPECTER depuis Hugging Face. Le calcul utilise les titres et résumés en local et conserve jusqu’à douze voisins par document avant réunion des paires. Importer specter-links.json dans **Réglages**. Réexécuter le calcul après une modification du corpus.

## Stockage et vérifications

Les projets restent dans le stockage local du navigateur ou dans IndexedDB. Les notices sont rapprochées par identifiant Zotero. Un export JSON inclut les archives locales. Les clés ne sont pas enregistrées dans le projet. Un export peut contenir des notes privées et des résumés. Conserver une sauvegarde JSON avant de vider le stockage ou de changer d’appareil.

Pour le développement local, lancer `python -m http.server 8000` à la racine puis ouvrir [Cognexus en local](http://localhost:8000). Les tests du moteur se lancent avec `node --test analysis.test.js`.

