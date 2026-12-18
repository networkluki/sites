// The glossary: every term in English and Swedish with a one-sentence definition. Search ignores
// case and diacritics and looks in both languages, so "overanpassning" finds "Överanpassning".

const t = (id, en, enDef, sv, svDef) => Object.freeze({ id, en: Object.freeze({ term: en, def: enDef }), sv: Object.freeze({ term: sv, def: svDef }) });

export const GLOSSARY = Object.freeze([
  t("accuracy", "Accuracy", "The share of all cases a classifier gets right.", "Träffsäkerhet", "Andelen av alla fall som en klassificerare får rätt."),
  t("bar-chart", "Bar chart", "A chart with one bar per category; the length of the bar shows the value.", "Stapeldiagram", "Ett diagram med en stapel per kategori; stapelns längd visar värdet."),
  t("bias", "Bias", "A systematic error: results that are skewed in one direction, for example against a group.", "Snedvridning (bias)", "Ett systematiskt fel: resultat som är förskjutna åt ett håll, till exempel mot en grupp."),
  t("box-plot", "Box plot", "A chart of the median, the quartiles and the outliers of a variable.", "Lådagram", "Ett diagram över en variabels median, kvartiler och extremvärden."),
  t("categorical", "Categorical variable", "A variable whose values are names of groups, such as city or product.", "Kategorisk variabel", "En variabel vars värden är namn på grupper, som stad eller produkt."),
  t("causation", "Causation", "When a change in one thing brings about a change in another.", "Orsakssamband (kausalitet)", "När en förändring i en sak åstadkommer en förändring i en annan."),
  t("centroid", "Centroid", "The centre of a cluster: the mean of its points.", "Centroid", "Mitten av ett kluster: medelvärdet av dess punkter."),
  t("clt", "Central limit theorem", "Means of large samples are approximately normally distributed, whatever the shape of the original distribution (with finite variance).", "Centrala gränsvärdessatsen", "Medelvärden av stora stickprov är ungefär normalfördelade, oavsett den ursprungliga fördelningens form (med ändlig varians)."),
  t("classification", "Classification", "Predicting which category a case belongs to.", "Klassificering", "Att förutsäga vilken kategori ett fall tillhör."),
  t("clustering", "Clustering", "Finding groups of similar rows in data without labels.", "Klustring", "Att hitta grupper av liknande rader i data utan etiketter."),
  t("confusion-matrix", "Confusion matrix", "A table of a classifier's results: true and false positives and negatives.", "Förväxlingsmatris", "En tabell över en klassificerares resultat: sanna och falska positiva och negativa."),
  t("correlation", "Correlation", "A measure, between −1 and 1, of how closely two variables follow a straight line.", "Korrelation", "Ett mått, mellan −1 och 1, på hur nära två variabler följer en rät linje."),
  t("cross-validation", "Cross-validation", "Evaluating a model by training and testing it several times on different parts of the data.", "Korsvalidering", "Att utvärdera en modell genom att träna och testa den flera gånger på olika delar av data."),
  t("data-frame", "DataFrame", "The table type in pandas: rows and named columns.", "DataFrame", "Tabelltypen i pandas: rader och namngivna kolumner."),
  t("distribution", "Distribution", "Which values a variable takes and how often.", "Fördelning", "Vilka värden en variabel antar och hur ofta."),
  t("f1", "F1 score", "The harmonic mean of precision and recall.", "F1-värde", "Det harmoniska medelvärdet av precision och täckning."),
  t("false-negative", "False negative", "A positive case that the model called negative: a miss.", "Falsk negativ", "Ett positivt fall som modellen kallade negativt: en miss."),
  t("false-positive", "False positive", "A negative case that the model called positive: a false alarm.", "Falsk positiv", "Ett negativt fall som modellen kallade positivt: ett falsklarm."),
  t("feature", "Feature", "An input column that a model uses to make its prediction.", "Egenskap (feature)", "En indatakolumn som en modell använder för sin förutsägelse."),
  t("histogram", "Histogram", "A chart of how many values fall in each interval.", "Histogram", "Ett diagram över hur många värden som hamnar i varje intervall."),
  t("iqr", "Interquartile range (IQR)", "Q3 minus Q1: the width of the middle half of the values.", "Kvartilavstånd (IQR)", "Q3 minus Q1: bredden på den mittersta halvan av värdena."),
  t("k-means", "k-means", "A clustering method that alternates between assigning points to the nearest centroid and moving the centroids.", "k-means", "En klustringsmetod som växlar mellan att ge punkter till närmaste centroid och att flytta centroiderna."),
  t("knn", "k-nearest neighbours", "Classifying a case by a vote among the k most similar cases.", "k närmaste grannar", "Att klassificera ett fall genom omröstning bland de k mest liknande fallen."),
  t("label", "Label", "The known answer for an example in supervised learning.", "Etikett (label)", "Det kända svaret för ett exempel i övervakad inlärning."),
  t("least-squares", "Least squares", "Choosing the line (or model) with the smallest sum of squared residuals.", "Minsta kvadratmetoden", "Att välja den linje (eller modell) som ger minst summa av kvadrerade residualer."),
  t("line-chart", "Line chart", "A chart of a value along an ordered axis, usually time.", "Linjediagram", "Ett diagram över ett värde längs en ordnad axel, oftast tid."),
  t("mean", "Mean", "The sum of the values divided by how many there are.", "Medelvärde", "Summan av värdena delad med antalet."),
  t("median", "Median", "The middle value when the values are sorted.", "Median", "Det mittersta värdet när värdena är sorterade."),
  t("missing-value", "Missing value", "A cell in a table that has no value.", "Saknat värde", "En cell i en tabell som inte har något värde."),
  t("mode", "Mode", "The most frequent value.", "Typvärde", "Det vanligaste värdet."),
  t("normal-distribution", "Normal distribution", "The symmetric bell-shaped distribution, described by its mean and standard deviation.", "Normalfördelning", "Den symmetriska klockformade fördelningen, som beskrivs av medelvärde och standardavvikelse."),
  t("ordinal", "Ordinal variable", "A categorical variable whose values have an order, such as S, M, L.", "Ordinal variabel", "En kategorisk variabel vars värden har en ordning, som S, M, L."),
  t("outlier", "Outlier", "A value far from the rest of the data.", "Extremvärde (outlier)", "Ett värde långt från resten av data."),
  t("overfitting", "Overfitting", "When a model has learned the noise in the training data and does worse on new data.", "Överanpassning", "När en modell har lärt sig bruset i träningsdata och fungerar sämre på ny data."),
  t("personal-data", "Personal data", "Any information relating to an identified or identifiable living person.", "Personuppgifter", "Varje upplysning som avser en identifierad eller identifierbar levande person."),
  t("population", "Population", "Everything or everyone you want to say something about.", "Population", "Allt eller alla som du vill uttala dig om."),
  t("precision", "Precision", "Of the cases a model called positive, the share that really were.", "Precision", "Av de fall en modell kallade positiva, andelen som verkligen var det."),
  t("probability", "Probability", "A number between 0 and 1 for how likely an event is.", "Sannolikhet", "Ett tal mellan 0 och 1 för hur trolig en händelse är."),
  t("quartile", "Quartile", "One of the three values that split sorted data into four equally large parts.", "Kvartil", "Ett av de tre värden som delar sorterad data i fyra lika stora delar."),
  t("r-squared", "R² (coefficient of determination)", "The share of the variation in y that a model accounts for.", "R² (förklaringsgrad)", "Den andel av variationen i y som en modell fångar."),
  t("range", "Range", "The largest value minus the smallest.", "Variationsbredd", "Det största värdet minus det minsta."),
  t("recall", "Recall", "Of the cases that really were positive, the share the model found.", "Täckning (recall)", "Av de fall som verkligen var positiva, andelen som modellen hittade."),
  t("regression", "Regression", "Describing how one numeric variable depends on others; also: predicting a number.", "Regression", "Att beskriva hur en numerisk variabel beror på andra; också: att förutsäga ett tal."),
  t("reproducibility", "Reproducibility", "That someone else can run the same steps and get the same result.", "Reproducerbarhet", "Att någon annan kan köra samma steg och få samma resultat."),
  t("residual", "Residual", "The actual value minus the value a model predicted.", "Residual", "Det verkliga värdet minus det värde en modell förutsade."),
  t("sample", "Sample", "The part of a population that you actually measure.", "Stickprov", "Den del av en population som du faktiskt mäter."),
  t("scatter-plot", "Scatter plot", "A chart with one point per observation: one variable on each axis.", "Spridningsdiagram", "Ett diagram med en punkt per observation: en variabel på varje axel."),
  t("seed", "Seed", "The starting value of a random number generator; the same seed gives the same numbers.", "Frö (seed)", "Startvärdet för en slumptalsgenerator; samma frö ger samma tal."),
  t("standard-deviation", "Standard deviation", "The square root of the variance: a typical distance from the mean.", "Standardavvikelse", "Roten ur variansen: ett typiskt avstånd till medelvärdet."),
  t("standard-error", "Standard error", "The standard deviation of a sample mean: σ / √n.", "Medelfel", "Standardavvikelsen för ett stickprovsmedelvärde: σ / √n."),
  t("supervised", "Supervised learning", "Machine learning from examples that have a known answer.", "Övervakad inlärning", "Maskininlärning från exempel som har ett känt svar."),
  t("test-data", "Test data", "Data put aside and used only to measure how a finished model performs.", "Testdata", "Data som läggs åt sidan och bara används för att mäta hur en färdig modell presterar."),
  t("threshold", "Threshold", "The score at and above which a case is called positive.", "Tröskel", "Den poäng från och med vilken ett fall kallas positivt."),
  t("tidy-data", "Tidy data", "A table where every variable is a column, every observation a row and every value a cell.", "Prydlig data (tidy data)", "En tabell där varje variabel är en kolumn, varje observation en rad och varje värde en cell."),
  t("training-data", "Training data", "The data a model is fitted to.", "Träningsdata", "Den data som en modell anpassas till."),
  t("underfitting", "Underfitting", "When a model is too simple to capture the pattern in the data.", "Underanpassning", "När en modell är för enkel för att fånga mönstret i data."),
  t("unsupervised", "Unsupervised learning", "Machine learning that looks for structure in data without answers.", "Oövervakad inlärning", "Maskininlärning som letar efter struktur i data utan facit."),
  t("variance", "Variance", "The average squared distance from the mean (divided by n, or by n − 1 for a sample).", "Varians", "Det genomsnittliga kvadrerade avståndet till medelvärdet (delat med n, eller med n − 1 för ett stickprov)."),
]);

export const MAX_GLOSSARY_QUERY = 60;

/** Lower case, without diacritics (å → a, é → e), with runs of other characters as one space. */
export function normalise(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9²]+/g, " ")
    .trim();
}

/**
 * The terms matching a query, sorted by the term in the given language. Every word of the query
 * must occur in the term or the definition, in either language. An empty query gives all terms.
 */
export function searchGlossary(query, lang = "en") {
  const key = lang === "sv" ? "sv" : "en";
  const wordsWanted = normalise(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY)).split(" ").filter(Boolean);
  const collator = new Intl.Collator(key);
  return GLOSSARY.filter((entry) => {
    const haystack = normalise(`${entry.en.term} ${entry.en.def} ${entry.sv.term} ${entry.sv.def}`);
    return wordsWanted.every((w) => haystack.includes(w));
  }).sort((a, b) => collator.compare(a[key].term, b[key].term));
}
