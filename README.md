# Cognexus

Cognexus est une application web de graphe de connaissances destinée à structurer un projet de recherche.

Elle permet de relier visuellement des concepts, articles, hypothèses, expériences, résultats et sections de manuscrit dans un même espace interactif.

## Fonctionnalités

- création et édition de nœuds de connaissances ;
- relations typées entre les nœuds ;
- recherche plein texte et filtres par type ;
- fiches détaillées avec résumé, statut, tags, référence, lien et notes ;
- visualisation interactive du graphe ;
- sauvegarde automatique dans le navigateur ;
- import et export de projets au format JSON ;
- mode clair et sombre ;
- installation en PWA ;
- fonctionnement compatible avec GitHub Pages.

## Stockage

La version actuelle stocke les données localement dans le navigateur. L’export JSON permet de sauvegarder ou transférer un projet vers un autre appareil.

## Déploiement

Le site est entièrement statique et peut être publié directement avec GitHub Pages depuis la branche `main`.


## Générer un graphe Zotero

Ouvrir Cognexus, choisir **Zotero**, coller une [clé personnelle de lecture](https://www.zotero.org/settings/keys/new) et cliquer sur **Générer le graphe**. La lecture de la bibliothèque personnelle suffit. Les droits d’écriture et d’accès aux fichiers ne sont pas nécessaires.

Cognexus demande à Zotero l’identifiant du compte, puis lit les collections et références par pages de 100. Les relations représentent le classement et les liens « Connexe » saisis dans Zotero. Les collections de groupe, notes, PDF et citations extraites des textes sont exclus. Les résumés sont limités à 480 caractères.

Un nouvel import ajoute les références et relations manquantes. Les modifications locales sont conservées. Les suppressions et corrections effectuées dans Zotero ne sont pas répercutées automatiquement. Les métadonnées sont sauvegardées dans le navigateur et incluses dans les exports JSON. La clé reste en mémoire pendant la requête et est exclue du cache et des exports.


## Explorer le graphe

- **Articles** affiche les articles, prépublications et communications, sans les dossiers. Les anciennes fiches sans type Zotero restent visibles. Réimporter la bibliothèque pour préciser leur type.
- **Dossiers** affiche la hiérarchie des collections.
- **Projet** réunit le graphe complet et les autres documents.
- **Choisir les dossiers** permet une sélection multiple. Les documents communs à plusieurs dossiers apparaissent une fois. Décocher « Inclure les sous-dossiers » pour limiter la sélection aux dossiers cochés. « Tout inclure » inclut aussi les documents non classés.
- **↺** rétablit la vue complète. Le menu permet de réinitialiser le projet local après confirmation et propose une sauvegarde JSON.

Les liens « Connexe » de Zotero sont affichés en vert. Les pointillés indiquent des proximités calculées parmi les articles importés à partir des noms et prénoms d’auteurs identiques, des tags ou d’au moins deux mots de titre communs. Les termes partagés par plus de 45 notices sont ignorés et chaque article reçoit au plus trois liens calculés. Ces rapprochements peuvent être ambigus.

Depuis une fiche avec DOI, **Vérifier les citations Crossref** recherche, après confirmation, les DOI des références déclarées pour cet article et les rapproche des notices du projet. Les flèches orange vont de la publication citante vers la publication citée. Une bibliographie incomplète ou sans DOI peut laisser des citations absentes du graphe. La clé Zotero ne quitte jamais les requêtes vers Zotero.


## Carte des articles

Ouvrir **Carte des articles** depuis le graphe ou **Carte autour de cet article** depuis une fiche. La sélection des dossiers s’applique à la carte. Choisir un centre par titre, auteur ou DOI, puis toucher un voisin pour afficher ses liens avec le centre. Le recentrage et le retour arrière permettent de parcourir le réseau. La carte ne modifie pas le graphe enregistré.

La carte retient jusqu’à 20 voisins. Le diamètre représente les citations reçues dans la sélection et la couleur indique l’année de publication. Les relations bibliographiques sont en trait plein, les liens enregistrés en pointillés courts et les proximités de métadonnées en tirets. Le filtre **Citations et bibliographies** exclut les liens uniquement thématiques ou déclarés comme connexes.

Le classement local combine références partagées (couplage bibliographique), articles citant les deux publications (co-citation), citations directes, relations enregistrées et correspondances de noms d’auteurs, tags et mots des titres. Les recouvrements sont normalisés par la moyenne géométrique des tailles des ensembles. Les distances sont illustratives.

Les vérifications Crossref conservent désormais les DOI cités, y compris ceux absents du projet. Pour enrichir une ancienne fiche, relancer la vérification depuis la fiche. Ces listes sont incluses dans les exports JSON. L’absence de lien peut simplement refléter une couverture bibliographique incomplète.


## Relier toute la bibliothèque

Le bouton analyse en une fois tous les articles déjà importés dans Cognexus, indépendamment de la sélection de dossiers et de la recherche. Il ouvre la vue Articles sans choisir de centre. La carte centrée reste accessible séparément.

Par défaut, le bouton transmet les DOI des publications à Crossref, un à un, sans clé Zotero. Décocher cette option limite le calcul aux données disponibles localement. Seuls les articles importés apparaissent comme nœuds. Les références externes identifiées par DOI peuvent néanmoins établir un couplage bibliographique entre deux articles de la bibliothèque.

Le calcul conserve les liens manuels et Zotero et ajoute les citations directes identifiables. Pour limiter la densité, chaque article propose ses cinq meilleurs rapprochements supplémentaires, puis les propositions sont réunies et dédoublonnées. Les liens indirects utilisent les bibliographies communes, les co-citations locales et les métadonnées. Les termes ou tags très fréquents sont écartés pour la recherche de candidats. Une absence de lien peut résulter de données manquantes.

Le bouton Bilan détaille la dernière analyse. La lecture peut être arrêtée pour afficher une carte partielle, puis relancée. Le cache IndexedDB conserve localement les résultats Crossref des vérifications groupées, réutilisés pendant 30 jours pour les bibliographies avec DOI et un jour pour les résultats vides. Les requêtes échouées sont réessayées au prochain lancement. Réinitialiser le projet efface aussi ce cache. Le JSON exporté contient les liens générés mais pas le cache séparé.


## Vue Globale

Cette vue rassemble tous les articles déjà importés dans Cognexus, y compris ceux sans dossier. Un même élément Zotero classé dans plusieurs collections apparaît une seule fois. Les dossiers, concepts et autres types de nœuds restent hors de cette carte. La recherche met les correspondances en évidence sans retirer les autres articles.

La vue Globale se lance après un import d’articles ou une analyse de la bibliothèque. Son ouverture ne déclenche aucune requête réseau. Les vues Articles et Dossiers retrouvent la sélection de dossiers de la session. Projet permet également de retrouver les autres types de nœuds. Le bouton Relier toute la bibliothèque reste disponible pour enrichir les relations.
