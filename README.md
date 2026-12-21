# Cognexus 3.1

Cognexus cartographie les articles d’une bibliothèque Zotero, explique leurs relations et permet de préparer des manuscrits. L’application fonctionne dans le navigateur, sans serveur applicatif à configurer.

## Première carte

1. Ouvrir **Zotero**, puis créer une clé personnelle autorisant la lecture de la bibliothèque.
2. Coller la clé et choisir les sources à interroger. Crossref reçoit les DOI si la vérification est cochée. La seconde option autorise le recours à Semantic Scholar et OpenCitations quand Crossref ne renvoie aucune référence.
3. Sélectionner **Générer mon univers scientifique**. Les articles non classés apparaissent sur la carte globale. Les dossiers, pièces jointes et notes restent distincts des articles.
4. Dans **Filtres**, choisir des dossiers, leurs sous-dossiers, une période, une méthode, une communauté ou un statut de lecture. **Tout voir** rétablit la carte globale.

Un projet vide affiche une démo en lecture seule de 72 notices issues de [SenseAtlas](https://github.com/lucper01/SenseAtlas), dont 54 avec des références DOI récupérées auprès de Crossref. Ces notices restent séparées du projet. Après réinitialisation, la démo réapparaît.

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

Les espaces TWIXAV + TWIXOLF, SOFT et VIBEX + VIBOLF sont proposés au départ. Créer d’autres espaces, associer des arguments à des articles, indiquer leur rôle et modifier l’ordre des paragraphes. Pour Quarto, télécharger **Quarto** et **CSL JSON** dans le même répertoire en conservant les noms proposés. **Zotero RIS** permet de transférer les notices. Vérifier les métadonnées avant publication.

Le menu **•••** donne accès à l’éditeur avancé, aux sauvegardes JSON et à la réinitialisation. L’éditeur historique et certains dialogues restent en français. Les cartes sont exportables en SVG et PNG. Le PDF utilise l’impression du navigateur.

## Similarité sémantique facultative

Exporter le projet JSON. Avec Python 3.12 dans un environnement dédié, exécuter les commandes suivantes.

```sh
python -m pip install torch "transformers>=4.57,<5" safetensors
python specter.py projet.cognexus.json
```

Le premier lancement télécharge les poids SPECTER depuis Hugging Face. Le calcul utilise les titres et résumés en local et conserve jusqu’à douze voisins par document avant réunion des paires. Importer specter-links.json dans **Réglages**. Réexécuter le calcul après une modification du corpus.

## Stockage et vérifications

Les projets restent dans le stockage local du navigateur ou dans IndexedDB. Une importation Zotero fusionne les notices par identifiant et conserve les données locales. Les suppressions distantes ne sont pas propagées. Les clés ne sont pas enregistrées dans le projet. Un export peut contenir des notes privées et des résumés. Conserver une sauvegarde JSON avant de vider le stockage ou de changer d’appareil.

Pour le développement local, lancer `python -m http.server 8000` à la racine puis ouvrir [Cognexus en local](http://localhost:8000). Les tests du moteur se lancent avec `node --test analysis.test.js`.
