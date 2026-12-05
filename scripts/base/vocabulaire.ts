// Vocabulaire de la base fictive de Speedway (scripts/base/generer.ts).
// Tout est inventé : personnes, entreprises, clients. Aucune école n'est produite (Diplôme
// sensible : seul l'intitulé du diplôme existe), aucun lien LinkedIn, des e-mails en .example
// et des numéros pris dans les tranches réservées à la fiction par l'ARCEP.
// Les prénoms ne disent rien du genre : aucun libellé n'est accordé d'après un prénom.

export type Weighted<T> = readonly [T, number];

// ---------- Personnes ----------
export const PRENOMS: string[] = [
  "Adam", "Adèle", "Agathe", "Agnès", "Ahmed", "Aïcha", "Alexandre", "Alexis", "Alice", "Aline", "Amandine", "Amel", "Amélie",
  "Amine", "Aminata", "Anaïs", "André", "Andrea", "Anh", "Anne", "Anne-Sophie", "Antoine", "Arthur", "Aurélien", "Aurore", "Awa",
  "Axel", "Aya", "Baptiste", "Bastien", "Benjamin", "Benoît", "Bernard", "Bilal", "Blandine", "Bruno", "Camille", "Capucine",
  "Carla", "Caroline", "Catherine", "Cédric", "Céline", "Charles", "Charlotte", "Chloé", "Christine", "Christophe", "Claire",
  "Clément", "Coralie", "Corentin", "Cyril", "Damien", "Daniel", "David", "Delphine", "Diane", "Dimitri", "Djamel", "Dorian",
  "Édouard", "Élise", "Elliot", "Elsa", "Emma", "Emmanuel", "Éric", "Erwan", "Estelle", "Étienne", "Fabien", "Fanny", "Fatima",
  "Fatou", "Félix", "Florence", "Florian", "François", "Frédéric", "Gabriel", "Gaëlle", "Gaspard", "Gilles", "Grégoire",
  "Guillaume", "Gwenaëlle", "Hamza", "Hélène", "Hervé", "Hugo", "Ibrahim", "Inès", "Isabelle", "Jade", "Jean", "Jean-Baptiste",
  "Jean-Marc", "Jeanne", "Jérémie", "Jérôme", "Joachim", "Johanna", "Jonathan", "Joseph", "Juliette", "Julien", "Justine",
  "Kamel", "Karim", "Kevin", "Khadija", "Laetitia", "Laura", "Laurent", "Léa", "Léna", "Léo", "Lina", "Linh", "Lisa", "Loïc",
  "Louis", "Louise", "Luc", "Lucas", "Lucie", "Lucien", "Ludovic", "Madeleine", "Maël", "Maëlle", "Malik", "Mamadou", "Manon",
  "Marc", "Margaux", "Mariam", "Marie", "Marie-Laure", "Marina", "Marine", "Marion", "Martin", "Mathilde", "Matthieu", "Maxime",
  "Maya", "Mehdi", "Mélanie", "Mickaël", "Mina", "Mohamed", "Morgane", "Moussa", "Myriam", "Nadia", "Naïma", "Nathalie",
  "Nathan", "Nicolas", "Nina", "Noah", "Noémie", "Nora", "Océane", "Olivier", "Omar", "Ophélie", "Oscar", "Ousmane", "Pascal",
  "Patrick", "Paul", "Pauline", "Philippe", "Pierre-Yves", "Quentin", "Rachid", "Raphaël", "Rayan", "Rémi", "Romain", "Ronan",
  "Rose", "Sabrina", "Salomé", "Samia", "Samir", "Samuel", "Sandra", "Sandrine", "Sarah", "Sébastien", "Selma", "Simon", "Sofia",
  "Sophie", "Stéphane", "Stéphanie", "Sylvain", "Sylvie", "Tanguy", "Thi", "Thibault", "Thierry", "Thomas", "Tiphaine", "Tom",
  "Valentin", "Valérie", "Victor", "Vincent", "Virginie", "Wassim", "Xavier", "Yanis", "Yann", "Yasmina", "Yasmine", "Youssef",
  "Ziad", "Zoé",
];

export const NOMS: string[] = [
  "Martin", "Bernard", "Thomas", "Petit", "Robert", "Richard", "Durand", "Dubois", "Moreau", "Laurent", "Simon", "Michel",
  "Lefebvre", "Leroy", "David", "Bertrand", "Fournier", "Girard", "Bonnet", "Dupont", "Rousseau", "Vincent", "Mercier", "Blanc",
  "Guérin", "Boyer", "Chevalier", "François", "Legrand", "Garcia", "Clément", "Morin", "Nicolas", "Mathieu", "Duval", "Denis",
  "Dumont", "Marie", "Noël", "Meyer", "Dufour", "Meunier", "Brun", "Blanchard", "Giraud", "Joly", "Rivière", "Lucas", "Brunet",
  "Gaillard", "Barbier", "Arnaud", "Martinez", "Gérard", "Schmitt", "Roy", "Leroux", "Colin", "Picard", "Roger", "Aubert",
  "Renaud", "Dumas", "Lacroix", "Olivier", "Philippe", "Bourgeois", "Rey", "Leclerc", "Payet", "Rolland", "Leclercq", "Guillaume",
  "Lecomte", "Lopez", "Jean", "Dupuy", "Guillot", "Hubert", "Berger", "Carpentier", "Sanchez", "Moulin", "Louis", "Deschamps",
  "Huet", "Perez", "Boucher", "Fleury", "Royer", "Klein", "Jacquet", "Adam", "Poirier", "Marty", "Aubry", "Guyot", "Carré",
  "Charles", "Renault", "Charpentier", "Ménard", "Maillard", "Baron", "Bailly", "Hervé", "Schneider", "Fernandez", "Le Gall",
  "Collet", "Léger", "Bouvier", "Julien", "Prévost", "Millet", "Perrot", "Daniel", "Le Roux", "Cousin", "Germain", "Breton",
  "Besson", "Langlois", "Rémy", "Le Goff", "Pelletier", "Lévêque", "Perrier", "Leblanc", "Barré", "Lebrun", "Marchal", "Weber",
  "Mallet", "Hamon", "Boulanger", "Jacob", "Monnier", "Michaud", "Rodriguez", "Guichard", "Gillet", "Étienne", "Grondin",
  "Poulain", "Tessier", "Chevallier", "Collin", "Chauvin", "Da Silva", "Bouchet", "Gay", "Lemaître", "Bénard", "Maréchal",
  "Humbert", "Reynaud", "Antoine", "Hoarau", "Perret", "Barthélemy", "Cordier", "Pichon", "Lejeune", "Gilbert", "Lamy",
  "Delaunay", "Pasquier", "Carlier", "Laporte", "Valentin", "Rivoire", "Fabre-Martin", "Delmas", "Teyssier", "Chabert",
  "Ravel", "Combe", "Brochard", "Ferrand", "Vial", "Bonnefoy", "Mazet", "Granger", "Vasseur", "Lafont", "Ollivier", "Raynal",
  "Benali", "Haddad", "Bouaziz", "Belkacem", "Mansouri", "Cherif", "Amrani", "Benkirane", "Bensaïd", "Brahimi", "Chaouch",
  "Djebbar", "El Amrani", "Hamidi", "Kaci", "Khelifi", "Lahlou", "Mebarki", "Ouali", "Rahmani", "Saïdi", "Taleb", "Zeroual",
  "Ziani", "Benyahia", "Meziane", "Boukhalfa", "Hadj", "Bakayoko", "Camara", "Coulibaly", "Diallo", "Diop", "Fofana", "Keita",
  "Konaté", "Ndiaye", "Sow", "Sy", "Touré", "Traoré", "Mensah", "Kouassi", "Nguyen", "Tran", "Le", "Pham", "Vo", "Dang", "Bui",
  "Hoang", "Chen", "Wang", "Zhang", "Li", "Liu", "Huang", "Kim", "Park", "Ferreira", "Pereira", "Santos", "Oliveira",
  "Rodrigues", "Gomes", "Costa", "Lopes", "Carvalho", "Teixeira", "Rossi", "Russo", "Ferrari", "Romano", "Colombo", "Ricci",
  "Marino", "Greco", "Bruno", "Conti", "Esposito", "Nowak", "Novak", "Horvat", "Schmidt", "Fischer", "Wagner", "Becker",
  "Hoffmann", "Kaya", "Yilmaz", "Demir", "Şahin", "Öztürk", "Arslan", "Petrov", "Popescu", "Ionescu", "Papadopoulos",
  "Fernández", "González", "Navarro", "Moreno", "Romero", "Alonso", "Iglesias", "Cohen", "Lévy", "Azoulay", "Benhamou",
  "Attal", "Kahn", "Bloch", "Gauthier", "Garnier", "Morel", "Perrin", "Marchand", "Lambert", "Faure", "Robin", "Masson",
  "Henry", "Muller", "Roux", "Caron", "Vidal", "Renard", "Dupuis", "Fontaine", "Roussel", "Lefèvre", "Lemoine", "Lemaire",
  "Bertin", "Fabre", "Roche", "Lenoir", "Moulinier", "Peyrot", "Chassagne", "Vernay", "Ducret", "Blanchet", "Mollard",
  "Cholet", "Favre", "Vuillermoz", "Pellet", "Bouchard", "Tardy", "Jacquemet", "Dufresne", "Rambaud", "Sauvage", "Tixier",
];

// ---------- Lieux ----------
export interface Area {
  label: string;
  region: string;
  weight: number;
  cities: Weighted<string>[];
}

export const AREAS: Area[] = [
  {
    label: "Île-de-France",
    region: "Île-de-France",
    weight: 33,
    cities: [
      ["Paris", 50], ["La Défense", 8], ["Boulogne-Billancourt", 6], ["Issy-les-Moulineaux", 5], ["Levallois-Perret", 4],
      ["Saint-Denis", 4], ["Nanterre", 3], ["Courbevoie", 3], ["Massy", 2], ["Montreuil", 3], ["Vincennes", 2],
      ["Rueil-Malmaison", 2], ["Neuilly-sur-Seine", 2], ["Saint-Ouen", 2], ["Guyancourt", 2], ["Clichy", 2],
    ],
  },
  {
    label: "Lyon et environs",
    region: "Auvergne-Rhône-Alpes",
    weight: 27,
    cities: [
      ["Lyon", 55], ["Villeurbanne", 10], ["Écully", 4], ["Caluire-et-Cuire", 3], ["Bron", 3], ["Vénissieux", 3],
      ["Limonest", 3], ["Vaulx-en-Velin", 2], ["Dardilly", 2], ["Saint-Priest", 3], ["Oullins", 2], ["Villefranche-sur-Saône", 2],
    ],
  },
  { label: "Nantes", region: "Pays de la Loire", weight: 6.5, cities: [["Nantes", 75], ["Saint-Herblain", 15], ["Rezé", 10]] },
  { label: "Lille", region: "Hauts-de-France", weight: 5.5, cities: [["Lille", 65], ["Villeneuve-d’Ascq", 15], ["Roubaix", 8], ["Marcq-en-Barœul", 12]] },
  { label: "Bordeaux", region: "Nouvelle-Aquitaine", weight: 5, cities: [["Bordeaux", 70], ["Mérignac", 20], ["Pessac", 10]] },
  { label: "Grenoble", region: "Auvergne-Rhône-Alpes", weight: 4, cities: [["Grenoble", 75], ["Meylan", 15], ["Échirolles", 10]] },
  { label: "Toulouse", region: "Occitanie", weight: 4, cities: [["Toulouse", 80], ["Blagnac", 12], ["Labège", 8]] },
  { label: "Marseille et Aix", region: "Provence-Alpes-Côte d’Azur", weight: 3, cities: [["Marseille", 65], ["Aix-en-Provence", 35]] },
  { label: "Rennes", region: "Bretagne", weight: 2.5, cities: [["Rennes", 90], ["Cesson-Sévigné", 10]] },
  { label: "Saint-Étienne", region: "Auvergne-Rhône-Alpes", weight: 1.5, cities: [["Saint-Étienne", 100]] },
  { label: "Annecy", region: "Auvergne-Rhône-Alpes", weight: 1.5, cities: [["Annecy", 100]] },
  { label: "Clermont-Ferrand", region: "Auvergne-Rhône-Alpes", weight: 1.2, cities: [["Clermont-Ferrand", 100]] },
  { label: "Strasbourg", region: "Grand Est", weight: 1.3, cities: [["Strasbourg", 100]] },
  { label: "Montpellier", region: "Occitanie", weight: 1.3, cities: [["Montpellier", 100]] },
  { label: "Côte d’Azur", region: "Provence-Alpes-Côte d’Azur", weight: 1, cities: [["Nice", 55], ["Sophia Antipolis", 45]] },
  { label: "Étranger", region: "Étranger", weight: 1.7, cities: [["Genève", 45], ["Lausanne", 15], ["Bruxelles", 20], ["Luxembourg", 20]] },
];

// ---------- Entreprises (toutes fictives) ----------
export interface Sector {
  label: string;
  weight: number;
  /** `{R}` reçoit une racine de ROOTS. */
  patterns: string[];
}

export const SECTORS: Sector[] = [
  { label: "Banque", weight: 10, patterns: ["Banque {R}", "Crédit {R}", "Caisse {R}", "Banque privée {R}"] },
  { label: "Assurance", weight: 8, patterns: ["Assurances {R}", "Mutuelle {R}", "Prévoyance {R}"] },
  { label: "Conseil", weight: 14, patterns: ["{R} Conseil", "{R} Consulting", "{R} Partners", "Cabinet {R}", "{R} Digital"] },
  { label: "Industrie", weight: 11, patterns: ["Groupe {R}", "Industries {R}", "{R} Mécanique", "Ateliers {R}", "{R} Composites"] },
  { label: "Énergie", weight: 5, patterns: ["Énergies {R}", "{R} Énergie", "{R} Hydro"] },
  { label: "Numérique", weight: 10, patterns: ["Studio {R}", "Atelier {R}", "{R} Software", "{R} Labs", "{R} Cloud"] },
  { label: "Distribution", weight: 6, patterns: ["Maison {R}", "Magasins {R}", "{R} Distribution", "Comptoir {R}"] },
  { label: "Transport et logistique", weight: 5, patterns: ["Transports {R}", "Logistique {R}", "{R} Fret", "{R} Mobilités"] },
  { label: "Santé", weight: 5, patterns: ["Laboratoires {R}", "Clinique {R}", "{R} Santé", "{R} Pharma"] },
  { label: "Secteur public", weight: 3.5, patterns: ["Office public {R}", "Agence {R}", "Établissement public {R}"] },
  { label: "Fintech", weight: 3, patterns: ["Fintech {R}", "Néobanque {R}", "{R} Pay"] },
  { label: "Télécoms", weight: 2.5, patterns: ["{R} Télécom", "Réseaux {R}", "{R} Connect"] },
  { label: "Agroalimentaire", weight: 4, patterns: ["Biscuiterie {R}", "Fromageries {R}", "Coopérative {R}", "Brasserie {R}"] },
  { label: "BTP et immobilier", weight: 4, patterns: ["Bâtisseurs {R}", "{R} Immobilier", "Construction {R}", "Foncière {R}"] },
  { label: "Services", weight: 3, patterns: ["{R} Services", "Groupe {R} Services", "{R} Facilities"] },
];

export const ROOTS: string[] = [
  "Saône", "Confluence", "Belledonne", "Vercors", "Chartreuse", "Beaujolais", "Dauphiné", "Forez", "Pilat", "Bugey", "Dombes",
  "Morvan", "Armor", "Opale", "Iroise", "Camargue", "Ventoux", "Luberon", "Cévennes", "Aubrac", "Quercy", "Médoc", "Gascogne",
  "Vexin", "Sologne", "Touraine", "Anjou", "Cotentin", "Ardenne", "Meije", "Écrins", "Estérel", "Belvédère", "Méridienne",
  "Boréale", "Zénith", "Orée", "Cordée", "Lisière", "Archipel", "Basalte", "Granit", "Quartz", "Ardoise", "Cèdre", "Mélèze",
  "Tilleul", "Héron", "Ibis", "Albatros", "Colibri", "Lynx", "Castor", "Arpège", "Hexa", "Ilot", "Vauban", "Lumière",
  "Brotteaux", "Fourvière", "Sextant", "Boussole", "Azimut", "Comète", "Équinoxe", "Solstice", "Nacelle", "Passerelle",
  "Ricochet", "Galet", "Rivage", "Estuaire", "Bocage", "Garrigue", "Lavande", "Glycine", "Capucine", "Verveine", "Pervenche",
  "Hirondelle", "Martinet", "Mésange", "Aigrette", "Chamois", "Bouquetin", "Edelweiss", "Gentiane", "Myrtille", "Noisetier",
];

/** Entreprises des écrans de la maquette, gardées telles quelles (secteur, ville du siège). */
export const FIXED_COMPANIES: [string, string, string][] = [
  ["Caisse Rhodanienne", "Banque", "Lyon"],
  ["Banque Saône", "Banque", "Lyon"],
  ["Crédit des Alpes", "Banque", "Grenoble"],
  ["Néobanque Ilot", "Fintech", "Paris"],
  ["Banque des Flandres", "Banque", "Lille"],
  ["Fintech Arpège", "Fintech", "Paris"],
  ["Assurances Lumière", "Assurance", "Lyon"],
  ["Mutuelle du Rhône", "Assurance", "Lyon"],
  ["Mutuelle Atlantique", "Assurance", "Nantes"],
  ["Groupe Hexa", "Industrie", "Paris"],
  ["Groupe Rhodanien", "Industrie", "Lyon"],
  ["Biscuiterie des Monts", "Agroalimentaire", "Annecy"],
  ["Énergies du Rhône", "Énergie", "Lyon"],
  ["Atelier Numérique", "Numérique", "Lyon"],
  ["Studio Pixel", "Numérique", "Bordeaux"],
  ["Lyonnaise de Services", "Services", "Lyon"],
  ["Transports Confluence", "Transport et logistique", "Lyon"],
  ["Logistique Garonne", "Transport et logistique", "Bordeaux"],
  ["Cabinet Vauban Conseil", "Conseil", "Paris"],
];

// ---------- Métiers ----------
export type FamilyId = "data" | "cloud" | "dev" | "produit" | "finance" | "erp" | "securite" | "business";

export interface Role {
  title: string;
  /** Années d'expérience habituelles sur ce poste. */
  min: number;
  max: number;
  weight: number;
  /** Compétences propres au poste (s'ajoutent à celles de la famille). */
  skills?: string[];
  /** Poste d'encadrement : « Management d’équipe » probable. */
  lead?: boolean;
  /** Compétences que certain·es seulement apportent : [compétence, probabilité]. */
  sometimes?: [string, number][];
}

export interface MissionTheme {
  /** « migration Snowflake » : « Mission migration Snowflake · Banque Saône ». */
  name: string;
  objet: string;
  equipe: string;
  manque: string;
  nonNegociable: string;
  tasks: string[];
  /** Profils capables de tenir la mission, du plus adapté au moins adapté. */
  targets: { title: string; pitch: string; risk: string; fit: 1 | 2 | 3 | 4 }[];
  common: string[];
  skills: string[];
  /** « À quoi ressemble une réussite à 6 mois ». */
  success: string;
}

export interface Family {
  id: FamilyId;
  label: string;
  /** Part des profils de la base. */
  weight: number;
  roles: Role[];
  core: string[];
  extra: string[];
  /** Affinité pour le secteur de l'employeur actuel. */
  sectors: Weighted<string>[];
  /** TJM du marché pour un profil confirmé (€ par jour) et salaire (k€ brut annuel). */
  tjm: [number, number];
  salary: [number, number];
  degrees: string[];
  certs: string[];
  /** Phrase « à propos » : {role}, {years}, {s1}, {s2}, {sector}. */
  about: string[];
  /** Description d'un poste passé : {s1}, {s2}, {company}. */
  xp: string[];
  themes: MissionTheme[];
}

export const FAMILIES: Family[] = [
  {
    id: "data",
    label: "Data",
    weight: 22,
    roles: [
      { title: "Data Analyst", min: 0, max: 7, weight: 3, skills: ["SQL", "Power BI", "Excel avancé", "Tableau"] },
      { title: "Data Engineer", min: 1, max: 9, weight: 4, skills: ["Python", "SQL", "Spark", "Airflow", "Kafka"], sometimes: [["Méthodes agiles", 0.06]] },
      { title: "Analytics Engineer", min: 2, max: 9, weight: 2, skills: ["dbt", "SQL", "Snowflake", "Looker"] },
      { title: "Data Scientist", min: 1, max: 10, weight: 2.5, skills: ["Python", "Machine learning", "SQL"] },
      { title: "Machine Learning Engineer", min: 3, max: 12, weight: 1.2, skills: ["Python", "Machine learning", "Docker", "MLflow"] },
      { title: "Consultant·e BI", min: 1, max: 12, weight: 2, skills: ["Power BI", "SQL", "Qlik", "Talend"] },
      // Certain·es ont déjà tenu le backlog de leur équipe (« PO Data Engineer »).
      { title: "Lead Data Engineer", min: 6, max: 15, weight: 1.5, skills: ["Python", "Spark", "Airflow", "Snowflake"], lead: true, sometimes: [["Méthodes agiles", 0.25]] },
      { title: "Data Architect", min: 8, max: 20, weight: 1, skills: ["Snowflake", "Databricks", "AWS", "Modélisation"] },
      { title: "Architecte cloud data", min: 8, max: 22, weight: 0.8, skills: ["Snowflake", "AWS", "Terraform", "Databricks"] },
      { title: "PO Data", min: 4, max: 14, weight: 1.2, skills: ["Méthodes agiles", "SQL", "Jira"] },
      // Un PO au passé technique (« PO technique, profil architecte ») : rare.
      { title: "Product Owner technique", min: 5, max: 14, weight: 0.45, skills: ["Méthodes agiles", "AWS", "Jira", "Snowflake", "Terraform"] },
      { title: "Data Manager", min: 7, max: 18, weight: 0.8, skills: ["Gouvernance des données", "SQL"], lead: true },
      { title: "Responsable BI", min: 8, max: 20, weight: 0.8, skills: ["Power BI", "SQL", "Talend"], lead: true },
      { title: "Head of Data", min: 10, max: 25, weight: 0.6, skills: ["Gouvernance des données", "Snowflake"], lead: true },
      { title: "Data Steward", min: 2, max: 12, weight: 0.6, skills: ["Gouvernance des données", "Collibra", "SQL"] },
      { title: "Lead Data Scientist", min: 7, max: 16, weight: 0.6, skills: ["Python", "Machine learning"], lead: true },
    ],
    core: ["SQL", "Python"],
    extra: ["dbt", "Snowflake", "Databricks", "Airflow", "Spark", "Kafka", "Power BI", "Tableau", "Looker", "AWS", "GCP", "Azure", "BigQuery", "Talend", "Git", "Docker", "PostgreSQL", "Scala"],
    sectors: [["Banque", 14], ["Assurance", 11], ["Conseil", 18], ["Numérique", 12], ["Distribution", 8], ["Énergie", 6], ["Industrie", 8], ["Fintech", 6], ["Santé", 5], ["Transport et logistique", 4], ["Télécoms", 4], ["Secteur public", 4]],
    tjm: [550, 850],
    salary: [45, 75],
    degrees: ["Master Informatique", "Diplôme d’ingénieur, spécialité données", "Master Statistique et data science", "Master MIAGE", "Doctorat en mathématiques appliquées"],
    certs: ["Snowflake SnowPro Core", "Databricks Data Engineer Associate", "Google Professional Data Engineer", "AWS Certified Data Engineer", "Microsoft Power BI Data Analyst", "dbt Analytics Engineering"],
    about: [
      "{role}, {years} ans dans la donnée. J’aime construire des plateformes que les métiers utilisent vraiment.",
      "{years} ans à rendre la donnée fiable et utile : {s1}, {s2}, et beaucoup de dialogue avec les métiers.",
      "{role} passionné·e par la qualité des données. Côté outils : {s1} et {s2}. Secteur {sector} depuis plusieurs années.",
      "Je transforme des données brutes en décisions. {s1} au quotidien, {s2} quand il faut industrialiser.",
    ],
    xp: [
      "Mise en place des pipelines de données et des tableaux de bord pour les équipes métier ({s1}, {s2}).",
      "Migration de l’entrepôt historique vers {s1}, industrialisation des traitements avec {s2}.",
      "Construction du socle de reporting réglementaire, du recueil des données jusqu’aux indicateurs.",
      "Modèles de prévision des ventes et de détection d’anomalies, mis en production avec {s1}.",
      "Gouvernance des données : dictionnaire, qualité, accompagnement des référents métier.",
    ],
    themes: [
      {
        name: "migration Snowflake",
        success: "Les trois premiers domaines migrés, et l’ancien entrepôt coupé pour la finance.",
        objet: "Migration de l’entrepôt on-premise vers Snowflake sur AWS",
        equipe: "4 data engineers internes, un chef de projet métier",
        manque: "Le pilotage, et quelqu’un pour trancher l’architecture",
        nonNegociable: "Une migration Snowflake déjà menée en production",
        tasks: ["Piloter la migration domaine par domaine", "Trancher les choix d’architecture avec l’équipe", "Couper l’ancien entrepôt pour la finance"],
        targets: [
          { title: "PO Data", pitch: "Pilote la migration avec les métiers et tient le planning.", risk: "Risque : moins à l’aise pour trancher seul·e l’architecture.", fit: 4 },
          { title: "Architecte cloud data", pitch: "Tranche l’architecture et sécurise la migration.", risk: "Risque : souvent au-dessus du budget.", fit: 4 },
          { title: "Lead Data Engineer", pitch: "Connaît les pièges de la migration de l’intérieur.", risk: "Risque : le pilotage n’est pas son cœur de métier.", fit: 3 },
        ],
        common: ["Snowflake", "SQL avancé", "Anglais professionnel"],
        skills: ["Snowflake", "dbt", "AWS", "SQL"],
      },
      {
        name: "plateforme data",
        success: "La plateforme en production pour deux domaines, avec des standards que l’équipe applique seule.",
        objet: "Construction de la plateforme data du groupe sur Databricks",
        equipe: "Une équipe data de 6 personnes, sans architecte",
        manque: "Une vision d’ensemble et des standards communs",
        nonNegociable: "Databricks en production sur un volume important",
        tasks: ["Définir les standards de développement", "Mettre en place l’ingestion et la qualité", "Accompagner l’équipe sur Databricks"],
        targets: [
          { title: "Data Architect", pitch: "Pose l’architecture cible et les standards.", risk: "Risque : profil rare sur la région.", fit: 4 },
          { title: "Lead Data Engineer", pitch: "Construit et entraîne l’équipe en même temps.", risk: "Risque : moins de recul sur la gouvernance.", fit: 3 },
          { title: "Data Engineer", pitch: "Renforce l’équipe sur l’ingestion.", risk: "Ne tiendra pas le rôle de référent seul·e.", fit: 2 },
        ],
        common: ["Databricks", "Spark", "Python"],
        skills: ["Databricks", "Spark", "Python", "Azure"],
      },
      {
        name: "reporting réglementaire",
        success: "Le reporting réglementaire produit sans retraitement manuel.",
        objet: "Refonte du reporting réglementaire et des indicateurs de risque",
        equipe: "Une équipe BI de 3 personnes et les contrôleurs des risques",
        manque: "Quelqu’un qui parle à la fois risque et données",
        nonNegociable: "Une expérience du reporting bancaire ou assurantiel",
        tasks: ["Recenser les indicateurs et leurs sources", "Refondre les tableaux de bord", "Fiabiliser la chaîne de production"],
        targets: [
          { title: "Consultant·e BI", pitch: "Refond les tableaux de bord sans casser l’existant.", risk: "Risque : connaissance métier à vérifier.", fit: 4 },
          { title: "PO Data", pitch: "Fait le lien avec les contrôleurs des risques.", risk: "Risque : moins technique.", fit: 3 },
          { title: "Data Analyst", pitch: "Renfort sur les indicateurs.", risk: "Trop junior pour porter la refonte.", fit: 2 },
        ],
        common: ["Power BI", "SQL", "Secteur banque ou assurance"],
        skills: ["Power BI", "SQL", "Talend"],
      },
    ],
  },
  {
    id: "cloud",
    label: "Cloud et DevOps",
    weight: 12,
    roles: [
      { title: "Administrateur·rice systèmes", min: 0, max: 18, weight: 1.5, skills: ["Linux", "VMware", "Active Directory"] },
      { title: "Ingénieur·e DevOps", min: 1, max: 12, weight: 4, skills: ["Kubernetes", "Terraform", "GitLab CI", "Docker"] },
      { title: "Ingénieur·e cloud", min: 2, max: 12, weight: 2.5, skills: ["AWS", "Azure", "Terraform"] },
      { title: "SRE", min: 3, max: 14, weight: 1.2, skills: ["Kubernetes", "Prometheus", "Grafana", "Go"] },
      { title: "Platform Engineer", min: 4, max: 14, weight: 1, skills: ["Kubernetes", "ArgoCD", "Helm"] },
      { title: "Architecte cloud", min: 8, max: 22, weight: 1.2, skills: ["AWS", "Azure", "Terraform", "FinOps"] },
      { title: "Lead DevOps", min: 7, max: 16, weight: 0.8, skills: ["Kubernetes", "Terraform"], lead: true },
      { title: "Ingénieur·e réseau", min: 1, max: 20, weight: 1, skills: ["Cisco", "Fortinet", "Réseaux"] },
      { title: "Consultant·e FinOps", min: 4, max: 14, weight: 0.4, skills: ["FinOps", "AWS", "Azure"] },
    ],
    core: ["Linux", "Docker"],
    extra: ["Kubernetes", "Terraform", "Ansible", "AWS", "Azure", "GCP", "GitLab CI", "Jenkins", "Prometheus", "Python", "Bash", "Helm", "OpenShift"],
    sectors: [["Conseil", 22], ["Numérique", 14], ["Banque", 10], ["Assurance", 8], ["Télécoms", 8], ["Industrie", 8], ["Distribution", 6], ["Énergie", 5], ["Secteur public", 5], ["Santé", 4]],
    tjm: [550, 800],
    salary: [45, 70],
    degrees: ["Diplôme d’ingénieur, spécialité informatique", "Master Réseaux et systèmes", "Licence professionnelle Systèmes et réseaux", "BTS Services informatiques aux organisations"],
    certs: ["AWS Certified Solutions Architect – Associate", "Certified Kubernetes Administrator", "Microsoft Azure Administrator", "HashiCorp Terraform Associate", "Google Associate Cloud Engineer"],
    about: [
      "{role} depuis {years} ans. J’automatise tout ce qui peut l’être : {s1}, {s2}.",
      "Des plateformes stables, des déploiements sans stress : c’est mon métier depuis {years} ans.",
      "{years} ans entre production et développement. {s1} et {s2} au quotidien, secteur {sector}.",
    ],
    xp: [
      "Migration des applications vers {s1}, mise en place des déploiements continus.",
      "Industrialisation de l’infrastructure avec {s1} et {s2}, astreintes et supervision.",
      "Construction de la plateforme d’hébergement interne et accompagnement des équipes de développement.",
      "Réduction de 30 % de la facture cloud par le dimensionnement et la gouvernance des comptes.",
    ],
    themes: [
      {
        name: "migration cloud",
        success: "La moitié des applications migrées, sans incident majeur.",
        objet: "Migration de 40 applications du datacenter vers Azure",
        equipe: "Une équipe infrastructure de 5 personnes, un architecte côté client",
        manque: "Quelqu’un pour industrialiser les déploiements",
        nonNegociable: "Terraform en production et une migration déjà menée",
        tasks: ["Industrialiser l’infrastructure avec Terraform", "Migrer les applications par vagues", "Former l’équipe interne"],
        targets: [
          { title: "Ingénieur·e cloud", pitch: "Migre et industrialise au quotidien.", risk: "Risque : peu de recul sur l’architecture.", fit: 4 },
          { title: "Architecte cloud", pitch: "Sécurise les choix et la trajectoire.", risk: "Risque : au-dessus du budget.", fit: 3 },
          { title: "Ingénieur·e DevOps", pitch: "Automatise les déploiements.", risk: "Risque : Azure à vérifier.", fit: 3 },
        ],
        common: ["Terraform", "Azure", "Anglais technique"],
        skills: ["Azure", "Terraform", "Kubernetes"],
      },
      {
        name: "industrialisation Kubernetes",
        success: "Toutes les nouvelles applications déployées sur la plateforme commune.",
        objet: "Mise en place d’une plateforme Kubernetes commune aux équipes produit",
        equipe: "Trois équipes produit, un ops interne",
        manque: "Une plateforme commune et des pratiques partagées",
        nonNegociable: "Kubernetes en production à grande échelle",
        tasks: ["Construire la plateforme et son outillage", "Écrire les standards de déploiement", "Accompagner les équipes produit"],
        targets: [
          { title: "Platform Engineer", pitch: "Construit la plateforme et son outillage.", risk: "Risque : profil très demandé.", fit: 4 },
          { title: "SRE", pitch: "Garantit la fiabilité en production.", risk: "Risque : moins tourné·e vers l’accompagnement.", fit: 3 },
          { title: "Ingénieur·e DevOps", pitch: "Renforce l’équipe sur les pipelines.", risk: "Risque : Kubernetes à grande échelle à vérifier.", fit: 3 },
        ],
        common: ["Kubernetes", "GitLab CI", "Observabilité"],
        skills: ["Kubernetes", "Helm", "ArgoCD", "GitLab CI"],
      },
    ],
  },
  {
    id: "dev",
    label: "Développement",
    weight: 20,
    roles: [
      { title: "Développeur·se full stack", min: 0, max: 12, weight: 4, skills: ["TypeScript", "React", "Node.js", "PostgreSQL"] },
      { title: "Développeur·se back-end Java", min: 0, max: 15, weight: 3, skills: ["Java", "Spring", "PostgreSQL", "Kafka"] },
      { title: "Développeur·se front-end", min: 0, max: 10, weight: 2.5, skills: ["TypeScript", "React", "Angular", "CSS"] },
      { title: "Développeur·se mobile", min: 1, max: 12, weight: 1.2, skills: ["Kotlin", "Swift", "Flutter"] },
      { title: "Développeur·se .NET", min: 0, max: 15, weight: 1.5, skills: ["C#", ".NET", "SQL Server", "Azure"] },
      { title: "Développeur·se Python", min: 0, max: 12, weight: 1.2, skills: ["Python", "Django", "FastAPI"] },
      { title: "Développeur·se PHP", min: 0, max: 12, weight: 0.8, skills: ["PHP", "Symfony", "MySQL"] },
      { title: "Tech Lead", min: 6, max: 16, weight: 1.5, skills: ["Java", "TypeScript", "Microservices"], lead: true },
      { title: "Lead Developer", min: 6, max: 15, weight: 1, skills: ["TypeScript", "Node.js"], lead: true },
      { title: "Architecte logiciel", min: 10, max: 25, weight: 0.8, skills: ["Microservices", "Java", "Kafka"] },
      { title: "Engineering Manager", min: 9, max: 20, weight: 0.6, skills: ["Méthodes agiles"], lead: true },
    ],
    core: ["Git"],
    extra: ["Docker", "Kubernetes", "AWS", "CI/CD", "Méthodes agiles", "SQL", "GraphQL", "Microservices", "Tests automatisés", "Linux"],
    sectors: [["Conseil", 24], ["Numérique", 22], ["Banque", 8], ["Assurance", 7], ["Distribution", 7], ["Fintech", 6], ["Transport et logistique", 5], ["Santé", 5], ["Industrie", 6], ["Télécoms", 4]],
    tjm: [450, 700],
    salary: [38, 65],
    degrees: ["Diplôme d’ingénieur, spécialité informatique", "Master Informatique", "Licence professionnelle Développement web", "BUT Informatique", "Titre professionnel Concepteur·rice développeur·se d’applications"],
    certs: ["Oracle Certified Professional Java", "AWS Certified Developer – Associate", "Microsoft Azure Developer Associate", "Professional Scrum Developer"],
    about: [
      "{role}, {years} ans de code. J’aime les produits utiles, les tests qui protègent et les revues bienveillantes.",
      "Je construis des applications solides avec {s1} et {s2}. {years} ans d’expérience, dont plusieurs dans le secteur {sector}.",
      "{years} ans de développement, du prototype à la production. {s1} au quotidien.",
    ],
    xp: [
      "Refonte de l’espace client ({s1}, {s2}), de la conception aux mises en production.",
      "Développement des API de paiement et de facturation, montée en charge et sécurité.",
      "Création d’une application mobile utilisée par 50 000 personnes chaque mois.",
      "Découpage du monolithe en services, mise en place des tests automatisés avec {s1}.",
    ],
    themes: [
      {
        name: "refonte de l’espace client",
        success: "Les parcours prioritaires en ligne, et une squad qui livre chaque semaine.",
        objet: "Refonte de l’espace client web et mobile",
        equipe: "Une squad de 5 développeurs, un PO et une designer",
        manque: "Un référent technique pour le front et les API",
        nonNegociable: "React et TypeScript en production sur un produit grand public",
        tasks: ["Porter l’architecture front", "Encadrer les revues de code", "Livrer les parcours prioritaires"],
        targets: [
          { title: "Tech Lead", pitch: "Porte l’architecture et fait grandir la squad.", risk: "Risque : souvent en poste, peu disponible.", fit: 4 },
          { title: "Lead Developer", pitch: "Livre vite sur les parcours prioritaires.", risk: "Risque : encadrement à vérifier.", fit: 3 },
          { title: "Développeur·se full stack", pitch: "Renforce la squad.", risk: "Ne tiendra pas le rôle de référent seul·e.", fit: 2 },
        ],
        common: ["React", "TypeScript", "Tests automatisés"],
        skills: ["React", "TypeScript", "Node.js"],
      },
      {
        name: "API de paiement",
        success: "Les nouvelles API en production, et plus aucun incident sur les flux.",
        objet: "Développement des API de paiement et de recouvrement",
        equipe: "Une équipe back-end de 4 personnes",
        manque: "De l’expérience sur les flux financiers à fort volume",
        nonNegociable: "Java et Kafka en production",
        tasks: ["Concevoir les nouvelles API", "Fiabiliser les flux existants", "Préparer la montée en charge"],
        targets: [
          { title: "Développeur·se back-end Java", pitch: "Développe et fiabilise les flux.", risk: "Risque : connaissance des paiements à vérifier.", fit: 4 },
          { title: "Architecte logiciel", pitch: "Sécurise la conception des API.", risk: "Risque : au-dessus du budget.", fit: 3 },
          { title: "Tech Lead", pitch: "Tient la qualité de l’équipe.", risk: "Risque : rare sur Java et Kafka.", fit: 3 },
        ],
        common: ["Java", "Kafka", "Microservices"],
        skills: ["Java", "Spring", "Kafka"],
      },
    ],
  },
  {
    id: "produit",
    label: "Produit et projet",
    weight: 14,
    roles: [
      { title: "Business Analyst", min: 1, max: 12, weight: 2, skills: ["Rédaction de spécifications", "SQL", "Recette"] },
      { title: "Product Owner", min: 2, max: 14, weight: 3.5, skills: ["Scrum", "Jira", "Méthodes agiles"] },
      { title: "Product Manager", min: 4, max: 16, weight: 1.8, skills: ["Discovery", "Méthodes agiles"] },
      { title: "Scrum Master", min: 3, max: 15, weight: 1.5, skills: ["Scrum", "Kanban", "Jira"] },
      { title: "Coach agile", min: 8, max: 22, weight: 0.7, skills: ["SAFe", "Scrum", "Conduite du changement"] },
      { title: "Chef·fe de projet", min: 3, max: 20, weight: 3, skills: ["Gestion de projet", "MS Project"] },
      { title: "Chef·fe de projet MOA", min: 3, max: 20, weight: 1.5, skills: ["Gestion de projet", "Recette", "Rédaction de spécifications"] },
      { title: "PMO", min: 2, max: 15, weight: 1.2, skills: ["Gestion de projet", "Excel avancé", "Reporting"] },
      { title: "Directeur·rice de projet", min: 12, max: 28, weight: 0.8, skills: ["Gestion de projet", "Conduite du changement"], lead: true },
      { title: "Head of Product", min: 10, max: 22, weight: 0.4, skills: ["Discovery"], lead: true },
      { title: "UX Designer", min: 1, max: 12, weight: 1, skills: ["Figma", "UX", "Tests utilisateurs"] },
    ],
    core: ["Méthodes agiles", "Gestion de projet"],
    extra: ["Scrum", "Jira", "Confluence", "SAFe", "Kanban", "Recette", "UX", "SQL", "Excel avancé", "Prince2", "Conduite du changement"],
    sectors: [["Conseil", 20], ["Banque", 12], ["Assurance", 12], ["Numérique", 12], ["Distribution", 8], ["Industrie", 8], ["Secteur public", 7], ["Santé", 5], ["Transport et logistique", 5], ["Télécoms", 4]],
    tjm: [500, 750],
    salary: [42, 70],
    degrees: ["Master Management de projet", "Diplôme d’école de commerce", "Master MIAGE", "Diplôme d’ingénieur généraliste", "Master Design d’interaction"],
    certs: ["Professional Scrum Product Owner I", "Professional Scrum Master I", "PMP", "Prince2 Foundation", "SAFe Agilist"],
    about: [
      "{role} depuis {years} ans. Je fais le lien entre les métiers et les équipes techniques, sans jargon.",
      "{years} ans à livrer des projets qui tiennent leurs promesses. {s1}, {s2}, et beaucoup d’écoute.",
      "J’aime transformer un besoin flou en produit clair. Secteur {sector}, {s1} au quotidien.",
    ],
    xp: [
      "Pilotage du programme de refonte du SI commercial, 4 équipes et 2 éditeurs.",
      "Responsable du backlog d’un produit B2B, découverte avec les clients et priorisation.",
      "Conduite du changement et formation de 300 utilisateurs au nouvel outil.",
      "Mise en place de l’agilité à l’échelle sur un portefeuille de 12 projets.",
    ],
    themes: [
      {
        name: "pilotage du programme",
        success: "Un planning tenu, et des comités qui décident.",
        objet: "Pilotage du programme de refonte du système de gestion",
        equipe: "4 équipes de développement, un éditeur, des référents métier",
        manque: "Un pilotage unique et une vision du planning",
        nonNegociable: "Un programme de plus de 3 équipes déjà piloté",
        tasks: ["Tenir le planning et les jalons", "Animer les comités", "Arbitrer avec les métiers"],
        targets: [
          { title: "Directeur·rice de projet", pitch: "Tient le programme et les comités.", risk: "Risque : au-dessus du budget.", fit: 4 },
          { title: "Chef·fe de projet", pitch: "Pilote au quotidien avec les équipes.", risk: "Risque : à l’échelle d’un programme, à vérifier.", fit: 3 },
          { title: "PMO", pitch: "Sécurise le suivi et le reporting.", risk: "Ne portera pas les arbitrages.", fit: 2 },
        ],
        common: ["Gestion de projet", "Comités de direction", "Conduite du changement"],
        skills: ["Gestion de projet", "Conduite du changement"],
      },
      {
        name: "PO portail courtiers",
        success: "La nouvelle souscription livrée et adoptée par les courtiers.",
        objet: "Product ownership du portail des courtiers",
        equipe: "Une squad de 6 personnes, sans PO depuis 3 mois",
        manque: "Quelqu’un pour prioriser avec les courtiers",
        nonNegociable: "Une expérience de PO sur un produit B2B",
        tasks: ["Reprendre le backlog", "Rencontrer les courtiers", "Livrer la nouvelle souscription"],
        targets: [
          { title: "Product Owner", pitch: "Reprend le backlog et livre.", risk: "Risque : secteur assurance à vérifier.", fit: 4 },
          { title: "Product Manager", pitch: "Apporte la vision produit.", risk: "Risque : peut chercher un rôle plus large.", fit: 3 },
          { title: "Business Analyst", pitch: "Spécifie finement les parcours.", risk: "Ne portera pas la priorisation.", fit: 2 },
        ],
        common: ["Product ownership", "Secteur assurance", "Scrum"],
        skills: ["Scrum", "Jira", "Méthodes agiles"],
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    weight: 10,
    roles: [
      { title: "Comptable", min: 0, max: 20, weight: 2.5, skills: ["Comptabilité générale", "Sage", "Excel avancé"] },
      { title: "Contrôleur·se de gestion", min: 1, max: 15, weight: 3.5, skills: ["Contrôle de gestion", "Excel avancé", "Power BI"] },
      { title: "Contrôleur·se de gestion industriel", min: 3, max: 15, weight: 1, skills: ["Comptabilité analytique", "SAP CO"] },
      { title: "Analyste financier", min: 1, max: 10, weight: 1.5, skills: ["Modélisation financière", "Excel avancé"] },
      { title: "Responsable comptable", min: 8, max: 25, weight: 1.2, skills: ["Clôture", "IFRS"], lead: true },
      { title: "Responsable consolidation", min: 8, max: 20, weight: 0.8, skills: ["Consolidation IFRS", "IFRS", "Tagetik"] },
      { title: "Trésorier·ère", min: 5, max: 20, weight: 0.6, skills: ["Trésorerie", "Kyriba"] },
      { title: "Credit manager", min: 3, max: 15, weight: 0.5, skills: ["Recouvrement", "SAP FI"] },
      { title: "RAF", min: 10, max: 25, weight: 0.8, skills: ["Clôture", "Fiscalité"], lead: true },
      { title: "DAF", min: 14, max: 30, weight: 0.6, skills: ["Consolidation IFRS", "Budget et prévisions"], lead: true },
      { title: "Consultant·e finance", min: 2, max: 14, weight: 1.2, skills: ["Anaplan", "Consolidation IFRS"] },
      { title: "Auditeur·rice", min: 0, max: 8, weight: 1, skills: ["Audit", "IFRS"] },
    ],
    core: ["Excel avancé"],
    extra: ["Consolidation IFRS", "IFRS", "US GAAP", "SAP FI", "SAP CO", "Power BI", "Anaplan", "Cegid", "Reporting financier", "Budget et prévisions", "SQL"],
    sectors: [["Industrie", 18], ["Conseil", 12], ["Distribution", 10], ["Banque", 8], ["Agroalimentaire", 8], ["BTP et immobilier", 8], ["Services", 8], ["Santé", 6], ["Transport et logistique", 6], ["Énergie", 5]],
    tjm: [550, 850],
    salary: [40, 80],
    degrees: ["Master Comptabilité, contrôle, audit", "Diplôme d’école de commerce", "DSCG", "Master Finance d’entreprise", "DCG"],
    certs: ["DSCG", "Certification Anaplan Model Builder", "Certification Tagetik"],
    about: [
      "{role}, {years} ans d’expérience. J’aime des chiffres justes, livrés à l’heure, et qui servent à décider.",
      "{years} ans en finance d’entreprise, dont plusieurs dans le secteur {sector}. {s1} et {s2} au quotidien.",
      "Clôtures, budgets, reporting : {years} ans à fiabiliser les chiffres et à les expliquer.",
    ],
    xp: [
      "Clôtures mensuelles et annuelles, reporting groupe en {s1}.",
      "Construction du budget et du suivi des écarts avec les directions opérationnelles.",
      "Consolidation de 25 filiales, passage aux normes IFRS 16.",
      "Mise en place des tableaux de bord de pilotage avec {s1}.",
    ],
    themes: [
      {
        name: "clôture et consolidation",
        success: "Deux clôtures tenues dans les délais, sans écart de consolidation.",
        objet: "Renfort sur la consolidation et les clôtures du groupe",
        equipe: "Une équipe de 3 consolideurs, un DAF exigeant",
        manque: "De l’expérience IFRS et du temps pour fiabiliser",
        nonNegociable: "Une consolidation IFRS multi-filiales déjà tenue",
        tasks: ["Tenir les clôtures trimestrielles", "Fiabiliser le reporting groupe", "Documenter les retraitements"],
        targets: [
          { title: "Responsable consolidation", pitch: "Tient les clôtures sans accompagnement.", risk: "Risque : au-dessus du budget.", fit: 4 },
          { title: "Consultant·e finance", pitch: "Fiabilise et documente.", risk: "Risque : outil de consolidation à vérifier.", fit: 3 },
          { title: "Contrôleur·se de gestion", pitch: "Renfort sur le reporting.", risk: "Consolidation IFRS rarement maîtrisée.", fit: 2 },
        ],
        common: ["Consolidation IFRS", "Excel avancé", "Anglais professionnel"],
        skills: ["Consolidation IFRS", "IFRS", "Tagetik"],
      },
      {
        name: "contrôle de gestion industriel",
        success: "Un budget construit avec le site, et des coûts de revient fiables.",
        objet: "Contrôle de gestion d’un site industriel de 400 personnes",
        equipe: "Un directeur de site, un contrôleur absent pour 9 mois",
        manque: "Le suivi des coûts de revient et du budget",
        nonNegociable: "Une expérience en contrôle de gestion industriel",
        tasks: ["Suivre les coûts de revient", "Préparer le budget", "Animer les revues mensuelles"],
        targets: [
          { title: "Contrôleur·se de gestion industriel", pitch: "Opérationnel·le dès la première semaine.", risk: "Risque : profil rare en mission.", fit: 4 },
          { title: "Contrôleur·se de gestion", pitch: "Tient le budget et le reporting.", risk: "Risque : coûts de revient à vérifier.", fit: 3 },
          { title: "Consultant·e finance", pitch: "Apporte méthode et outils.", risk: "Risque : moins présent·e sur le terrain.", fit: 2 },
        ],
        common: ["Contrôle de gestion", "SAP CO", "Présence sur site"],
        skills: ["Comptabilité analytique", "SAP CO", "Excel avancé"],
      },
    ],
  },
  {
    id: "erp",
    label: "ERP et SAP",
    weight: 7,
    roles: [
      { title: "Consultant·e SAP FI/CO", min: 1, max: 20, weight: 2.5, skills: ["SAP FI", "SAP CO", "SAP S/4HANA"] },
      { title: "Consultant·e SAP MM/SD", min: 1, max: 20, weight: 2, skills: ["SAP MM", "SAP SD"] },
      { title: "Consultant·e SAP PP/QM", min: 2, max: 20, weight: 0.8, skills: ["SAP PP", "SAP QM"] },
      { title: "Développeur·se ABAP", min: 0, max: 20, weight: 1.5, skills: ["ABAP", "SAP Fiori"] },
      { title: "Consultant·e S/4HANA", min: 3, max: 20, weight: 1.2, skills: ["SAP S/4HANA", "SAP HANA"] },
      { title: "Architecte SAP", min: 10, max: 25, weight: 0.5, skills: ["SAP S/4HANA", "SAP BTP"] },
      { title: "Chef·fe de projet ERP", min: 8, max: 22, weight: 1, skills: ["Gestion de projet", "SAP S/4HANA"], lead: true },
      { title: "Consultant·e Microsoft Dynamics", min: 1, max: 15, weight: 0.6, skills: ["Dynamics 365"] },
    ],
    core: ["SAP"],
    extra: ["SAP S/4HANA", "SAP BW", "SAP Fiori", "Recette", "Gestion de projet", "SQL", "Excel avancé"],
    sectors: [["Conseil", 30], ["Industrie", 22], ["Distribution", 10], ["Agroalimentaire", 8], ["Énergie", 7], ["Transport et logistique", 7], ["Santé", 6], ["BTP et immobilier", 5]],
    tjm: [600, 900],
    salary: [45, 80],
    degrees: ["Diplôme d’ingénieur, spécialité systèmes d’information", "Master MIAGE", "Diplôme d’école de commerce", "Master Systèmes d’information"],
    certs: ["SAP Certified Application Associate – S/4HANA Finance", "SAP Certified Development Associate – ABAP", "SAP Certified Application Associate – Sourcing and Procurement"],
    about: [
      "{role} depuis {years} ans. Des déploiements SAP réussis, côté métier comme côté technique.",
      "{years} ans d’intégration SAP, secteur {sector}. {s1} et {s2}.",
    ],
    xp: [
      "Déploiement de {s1} sur 6 pays, de la conception à la reprise de données.",
      "Tierce maintenance applicative SAP, évolutions et support aux utilisateurs clés.",
      "Migration ECC vers S/4HANA, ateliers métier et recette.",
    ],
    themes: [
      {
        name: "déploiement S/4HANA",
        success: "La bascule des trois filiales réussie, clôture comprise.",
        objet: "Déploiement de SAP S/4HANA Finance sur trois filiales",
        equipe: "Un intégrateur, une équipe finance de 8 utilisateurs clés",
        manque: "Une expertise FI/CO côté client",
        nonNegociable: "Un projet S/4HANA Finance déjà livré",
        tasks: ["Animer les ateliers finance", "Valider le paramétrage de l’intégrateur", "Préparer la recette et la bascule"],
        targets: [
          { title: "Consultant·e SAP FI/CO", pitch: "Parle finance et paramétrage.", risk: "Risque : S/4HANA à vérifier.", fit: 4 },
          { title: "Consultant·e S/4HANA", pitch: "Connaît la nouvelle version.", risk: "Risque : moins fort·e sur le contrôle de gestion.", fit: 3 },
          { title: "Chef·fe de projet ERP", pitch: "Tient l’intégrateur et le planning.", risk: "Ne fera pas le paramétrage.", fit: 2 },
        ],
        common: ["SAP FI", "SAP CO", "S/4HANA"],
        skills: ["SAP FI", "SAP CO", "SAP S/4HANA"],
      },
    ],
  },
  {
    id: "securite",
    label: "Cybersécurité",
    weight: 6,
    roles: [
      { title: "Analyste SOC", min: 0, max: 8, weight: 2.5, skills: ["SIEM", "Splunk", "Gestion des incidents"] },
      { title: "Ingénieur·e sécurité", min: 2, max: 15, weight: 2.5, skills: ["Firewall", "Fortinet", "IAM"] },
      { title: "Pentester", min: 1, max: 12, weight: 1.2, skills: ["Tests d’intrusion", "Burp Suite", "Python"] },
      { title: "Consultant·e GRC", min: 2, max: 16, weight: 1.5, skills: ["ISO 27001", "EBIOS RM", "Gestion des risques"] },
      { title: "Architecte sécurité", min: 8, max: 22, weight: 0.8, skills: ["Zero Trust", "IAM", "Azure"] },
      { title: "RSSI", min: 12, max: 28, weight: 0.6, skills: ["ISO 27001", "NIS2", "Gestion des risques"], lead: true },
      { title: "Ingénieur·e IAM", min: 2, max: 14, weight: 0.8, skills: ["IAM", "Active Directory", "Okta"] },
      { title: "Responsable SOC", min: 7, max: 18, weight: 0.4, skills: ["SIEM", "Gestion des incidents"], lead: true },
    ],
    core: ["Cybersécurité"],
    extra: ["ISO 27001", "NIS2", "RGPD", "SIEM", "Splunk", "QRadar", "CrowdStrike", "Linux", "Python", "Azure", "Active Directory"],
    sectors: [["Conseil", 26], ["Banque", 12], ["Assurance", 8], ["Secteur public", 10], ["Industrie", 8], ["Énergie", 8], ["Télécoms", 8], ["Santé", 6], ["Numérique", 8]],
    tjm: [600, 900],
    salary: [45, 85],
    degrees: ["Diplôme d’ingénieur, spécialité cybersécurité", "Master Sécurité des systèmes d’information", "Licence professionnelle Cybersécurité"],
    certs: ["CISSP", "ISO 27001 Lead Implementer", "CEH", "OSCP", "CompTIA Security+"],
    about: [
      "{role}, {years} ans à protéger des systèmes qui ne peuvent pas s’arrêter.",
      "{years} ans en cybersécurité, secteur {sector}. {s1}, {s2}, et un vrai goût pour la pédagogie.",
    ],
    xp: [
      "Mise en conformité ISO 27001 et pilotage des audits de certification.",
      "Supervision et réponse aux incidents au sein d’un SOC 24/7 ({s1}).",
      "Tests d’intrusion applicatifs et accompagnement des équipes de développement.",
    ],
    themes: [
      {
        name: "mise en conformité NIS2",
        success: "L’analyse d’écart faite, et le plan validé par le comité de direction.",
        objet: "Mise en conformité NIS2 du groupe et de ses filiales",
        equipe: "Un RSSI seul, des correspondants sécurité dans les filiales",
        manque: "Un appui méthodologique et du temps pour piloter",
        nonNegociable: "Une démarche de conformité déjà menée (ISO 27001 ou NIS)",
        tasks: ["Réaliser l’analyse d’écart", "Bâtir le plan de mise en conformité", "Accompagner les filiales"],
        targets: [
          { title: "Consultant·e GRC", pitch: "Porte l’analyse d’écart et le plan.", risk: "Risque : NIS2 encore récente pour tout le monde.", fit: 4 },
          { title: "RSSI", pitch: "Tient le rôle de RSSI de transition.", risk: "Risque : au-dessus du budget.", fit: 3 },
          { title: "Ingénieur·e sécurité", pitch: "Met en œuvre les mesures techniques.", risk: "Moins à l’aise sur la gouvernance.", fit: 2 },
        ],
        common: ["ISO 27001", "Gestion des risques", "Pédagogie"],
        skills: ["ISO 27001", "NIS2", "EBIOS RM"],
      },
    ],
  },
  {
    id: "business",
    label: "Commercial et RH",
    weight: 9,
    roles: [
      { title: "Business Manager", min: 1, max: 15, weight: 2.5, skills: ["Prospection", "Négociation", "ESN"] },
      { title: "Ingénieur·e d’affaires", min: 1, max: 15, weight: 2, skills: ["Prospection", "Grands comptes", "Négociation"] },
      { title: "Account Manager", min: 2, max: 15, weight: 1.2, skills: ["Grands comptes", "Salesforce"] },
      { title: "Chargé·e de recrutement", min: 0, max: 10, weight: 2.5, skills: ["Recrutement", "Sourcing", "Entretiens"] },
      { title: "Talent Acquisition Manager", min: 4, max: 15, weight: 1, skills: ["Recrutement", "Marque employeur"], lead: true },
      { title: "Responsable RH", min: 6, max: 22, weight: 1, skills: ["Droit social", "SIRH", "Paie"], lead: true },
      { title: "HRBP", min: 5, max: 18, weight: 0.8, skills: ["Droit social", "Gestion des talents"] },
      { title: "Directeur·rice commercial", min: 12, max: 28, weight: 0.5, skills: ["Développement commercial", "Management d’équipe"], lead: true },
      { title: "Responsable d’agence", min: 10, max: 25, weight: 0.6, skills: ["Développement commercial", "ESN"], lead: true },
      { title: "Head of Sales", min: 10, max: 22, weight: 0.3, skills: ["SaaS B2B", "Développement commercial"], lead: true },
      { title: "Office manager", min: 1, max: 12, weight: 0.6, skills: ["Services généraux", "Excel"] },
    ],
    core: [],
    extra: ["Salesforce", "HubSpot", "LinkedIn Recruiter", "Excel", "Négociation", "Recrutement"],
    sectors: [["Conseil", 40], ["Numérique", 14], ["Services", 10], ["Distribution", 8], ["Industrie", 8], ["Banque", 5], ["Assurance", 5], ["Santé", 5], ["Transport et logistique", 5]],
    tjm: [400, 650],
    salary: [35, 70],
    degrees: ["Diplôme d’école de commerce", "Master Ressources humaines", "Licence professionnelle Commerce", "BTS Négociation et digitalisation de la relation client"],
    certs: [],
    about: [
      "{role}, {years} ans d’expérience. J’aime les relations qui durent, côté clients comme côté candidats.",
      "{years} ans entre clients, consultants et candidats. Secteur {sector}.",
    ],
    xp: [
      "Développement d’un portefeuille de 15 comptes, création de l’agence régionale.",
      "Recrutement de 40 consultants par an, du sourcing à l’intégration.",
      "Accompagnement des managers sur les entretiens annuels et la mobilité interne.",
    ],
    themes: [],
  },
];

// ---------- Langues ----------
export const LANGUAGES: { name: string; p: number; levels: Weighted<string>[] }[] = [
  { name: "Anglais", p: 0.86, levels: [["notions", 9], ["professionnel", 36], ["courant", 38], ["capacité professionnelle complète", 9], ["bilingue", 8]] },
  { name: "Espagnol", p: 0.16, levels: [["notions", 45], ["professionnel", 30], ["courant", 18], ["bilingue", 7]] },
  { name: "Allemand", p: 0.08, levels: [["notions", 45], ["professionnel", 30], ["courant", 18], ["bilingue", 7]] },
  { name: "Italien", p: 0.05, levels: [["notions", 40], ["professionnel", 30], ["courant", 20], ["bilingue", 10]] },
  { name: "Arabe", p: 0.06, levels: [["notions", 20], ["professionnel", 20], ["courant", 30], ["bilingue", 30]] },
  { name: "Portugais", p: 0.035, levels: [["notions", 30], ["professionnel", 25], ["courant", 25], ["bilingue", 20]] },
  { name: "Chinois", p: 0.015, levels: [["notions", 40], ["courant", 30], ["bilingue", 30]] },
  { name: "Néerlandais", p: 0.012, levels: [["notions", 50], ["professionnel", 30], ["courant", 20]] },
  { name: "Vietnamien", p: 0.01, levels: [["courant", 50], ["bilingue", 50]] },
];

// ---------- Clients : interlocuteurs ----------
export const CONTACT_ROLES: string[] = [
  "DSI", "DSI adjoint·e", "Responsable data", "Head of Data", "Directeur·rice financier", "DRH", "Responsable des achats",
  "CTO", "Directeur·rice de projet", "Responsable infrastructure", "RSSI", "Responsable applicatif", "Directeur·rice des opérations",
];

// ---------- Textes des échanges ----------
export const APPROACH_OPENINGS: string[] = [
  "Bonjour {first},\n\nVotre parcours chez {company} a retenu mon attention.",
  "Bonjour {first},\n\nJe vous écris parce que votre expérience de {role} chez {company} correspond à un besoin que je suis en ce moment.",
  "Bonjour {first},\n\nVotre profil correspond à ce que nous cherchons : {why_lc}.",
];
export const APPROACH_BODIES_MISSION: string[] = [
  "Un de nos clients, {client_desc}, cherche quelqu’un pour une mission de {duration} à {city} : {objet_lc}.",
  "Nous accompagnons {client_desc} sur {objet_def}, à démarrer {start}, pour {duration}.",
];
export const APPROACH_BODIES_CDI: string[] = [
  "Diametral recrute un·e {title} en CDI à {city}, au sein d’une équipe qui grandit.",
  "Nous ouvrons un poste de {title} en CDI à {city}, avec de vrais sujets et une équipe solide.",
];
export const APPROACH_CLOSINGS: string[] = [
  "Seriez-vous ouvert·e à en parler 20 minutes cette semaine ?\n\n{sender}",
  "Si le sujet vous intéresse, je vous propose un premier échange, à l’heure qui vous arrange.\n\n{sender}",
  "Est-ce que cela vous parle ? Je peux vous en dire plus de vive voix.\n\n{sender}",
];
export const FOLLOW_UPS: string[] = [
  "Bonjour {first}, je me permets de revenir vers vous au sujet de mon message de la semaine dernière. Le sujet est toujours d’actualité. {sender}",
  "Bonjour {first}, je relance une seule fois : si ce n’est pas le moment, aucun souci, dites-le-moi simplement. {sender}",
];
export const REPLIES: Record<"interested" | "later" | "not_interested", string[]> = {
  interested: [
    "Bonjour, merci pour votre message. Le sujet m’intéresse, je suis disponible pour en parler cette semaine.",
    "Bonjour, oui volontiers. Pouvez-vous m’en dire plus sur l’équipe et le calendrier ?",
    "Merci, c’est le genre de sujet que je regarde en ce moment. Échangeons quand vous voulez.",
    "Bonjour, ça tombe bien, je réfléchis à la suite. Je suis libre jeudi ou vendredi.",
  ],
  later: [
    "Bonjour, merci. Je suis engagé·e sur un projet jusqu’à la fin du trimestre, recontactez-moi après.",
    "Merci pour votre message. Pas pour le moment, mais je serai ouvert·e d’ici quelques mois.",
    "Bonjour, le sujet est intéressant mais le timing ne va pas. Revenons-en au printemps ?",
  ],
  not_interested: [
    "Bonjour, merci pour votre message, mais je ne suis pas à l’écoute en ce moment.",
    "Merci, mais je viens de prendre un nouveau poste.",
    "Bonjour, ce n’est pas ce que je recherche, bonne continuation.",
  ],
};
export const SLOT_MESSAGES: string[] = [
  "Merci {first} ! Je vous propose trois créneaux pour un premier entretien avec {interviewer} : choisissez celui qui vous convient. {sender}",
  "Parfait, voici quelques créneaux pour échanger avec {interviewer}. {sender}",
];

/** Réunion de cadrage : questions du recruteur et réponses du client, sujet par sujet. */
export const MEETING_TOPICS: { key: string; ask: string[]; answer: string[] }[] = [
  { key: "contexte", ask: ["Pour commencer, pouvez-vous me raconter le contexte ?", "Qu’est-ce qui vous amène à chercher quelqu’un aujourd’hui ?"], answer: ["Aujourd’hui, {equipe_lc}. Le sujet, c’est : {objet_lc}. Et on se rend compte qu’il nous manque quelqu’un.", "On a un vrai sujet : {objet_lc}. L’équipe est là, mais il manque {manque_lc}."] },
  { key: "objet", ask: ["Concrètement, quel est l’objet de la mission ?"], answer: ["L’objet de la mission : {objet_lc}.", "{objet}, avec des premiers résultats attendus vite."] },
  { key: "equipe", ask: ["Qui est en place aujourd’hui ?", "Comment est composée l’équipe ?"], answer: ["On a {equipe_lc}.", "Il y a {equipe_lc}, et des métiers très impliqués."] },
  { key: "manque", ask: ["Qu’est-ce qui manque, précisément ?"], answer: ["Ce qui manque, c’est {manque_lc}.", "Honnêtement : {manque_lc}."] },
  { key: "nonNegociable", ask: ["Qu’est-ce qui est non négociable ?"], answer: ["Ce qui est non négociable, c’est {nonneg_lc}.", "Pour nous, {nonneg_lc}. Sans ça, ce n’est pas la peine."] },
  { key: "demarrage", ask: ["Pour quand vous faut-il quelqu’un ?"], answer: ["Idéalement : {start_lc}.", "Côté calendrier : {start_lc}."] },
  { key: "duree", ask: ["Et sur quelle durée ?"], answer: ["{duration}, et ça peut se prolonger.", "On part sur {duration}."] },
  { key: "rythme", ask: ["Quel rythme sur site ?"], answer: ["{rhythm}.", "On demande {rhythm_lc}, le reste en télétravail."] },
  { key: "budget", ask: ["Avez-vous une enveloppe en tête ?", "Côté budget, où en êtes-vous ?"], answer: ["On a prévu {budget_lc}.", "Notre budget, c’est {budget_lc}. On peut en discuter."] },
  { key: "reussite", ask: ["À quoi ressemble une réussite à 6 mois ?"], answer: ["{success}", "Si dans 6 mois on a {success_lc}, on aura gagné."] },
];

// ---------- Caisse Rhodanienne, le client de la démonstration ----------
// 01c « Ce que l’on sait déjà du client » : « 2 missions passées avec Diametral, dont une
// migration de reporting en 2025. Dernier cadrage : mars 2026, avec Hélène Vasseur. »

/** La mission de 2025, écrite pour ce client seulement : elle n'est jamais tirée au hasard. */
export const REPORTING_MIGRATION: MissionTheme = {
  name: "migration de reporting",
  success: "Les rapports de pilotage tous migrés, et l’ancien outil coupé pour la finance.",
  objet: "Migration du reporting de pilotage vers Power BI",
  equipe: "Une équipe BI de 3 personnes, des référents dans chaque direction",
  manque: "Quelqu’un pour mener la migration, rapport par rapport",
  nonNegociable: "Une migration de reporting déjà menée de bout en bout",
  tasks: ["Recenser les rapports et leurs usages", "Migrer les rapports par lots, avec les directions", "Couper l’ancien outil avec la finance"],
  targets: [
    { title: "Consultant·e BI", pitch: "Migre les rapports sans casser l’existant.", risk: "Risque : connaissance bancaire à vérifier.", fit: 4 },
    { title: "PO Data", pitch: "Tient le plan de migration avec les directions.", risk: "Risque : moins à l’aise sur Power BI.", fit: 3 },
    { title: "Data Analyst", pitch: "Renfort sur la recette des rapports.", risk: "Trop junior pour porter la migration.", fit: 2 },
  ],
  common: ["Power BI", "SQL", "Secteur banque ou assurance"],
  skills: ["Power BI", "SQL", "Talend"],
};

/** Mars 2026 : point de cadrage de la suite de la mission, avec la DSI adjointe seule. */
export const FOLLOW_UP_LINES: { speaker: "owner" | "client"; text: string }[] = [
  { speaker: "owner", text: "Merci de prendre ce temps. Où en est la migration du reporting ?" },
  { speaker: "client", text: "Les rapports de pilotage sont tous passés sur Power BI, et la finance a coupé l’ancien outil en janvier." },
  { speaker: "owner", text: "Qu’est-ce qui reste à faire ?" },
  { speaker: "client", text: "Les indicateurs de risque, et documenter toute la chaîne. On garde la même personne jusqu’à l’été." },
  { speaker: "owner", text: "Très bien. Et ensuite ?" },
  { speaker: "client", text: "On aura sans doute un besoin plus large sur la donnée, avec Thomas Roux. On en reparle d’ici la fin de l’année." },
  { speaker: "owner", text: "Entendu, je le note et je reviens vers vous." },
];
