// The glossary: every term in English and Swedish with a one-sentence definition, and the
// diacritics-insensitive search used on the glossary page.

/** Lower case, without diacritics (å, ä, ö → a, a, o), so that "overanpassning" finds "överanpassning". */
export function fold(text) {
  return String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** The entries whose term or definition (in either language) contains every word of the query. */
export function searchGlossary(entries, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...entries];
  return entries.filter((e) => {
    const hay = fold(`${e.en[0]} ${e.en[1]} ${e.sv[0]} ${e.sv[1]}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Sorted by the term in the given language. */
export function sortGlossary(entries, lang) {
  return [...entries].sort((a, b) => a[lang][0].localeCompare(b[lang][0], lang));
}

const e = (id, en, enDef, sv, svDef) => Object.freeze({ id, en: Object.freeze([en, enDef]), sv: Object.freeze([sv, svDef]) });

export const GLOSSARY = Object.freeze([
  e("accuracy", "Accuracy", "The share of predictions that are right.", "Träffsäkerhet", "Andelen förutsägelser som är rätt."),
  e("activation", "Activation function", "The non-linear function a neuron applies to its weighted sum, such as tanh, sigmoid or ReLU.", "Aktiveringsfunktion", "Den icke-linjära funktion som en neuron använder på sin viktade summa, till exempel tanh, sigmoid eller ReLU."),
  e("auc", "AUC", "Area under the ROC curve: 1 for a perfect ranking, 0.5 for random scores.", "AUC", "Arean under ROC-kurvan: 1 för en perfekt rangordning, 0,5 för slumpmässiga poäng."),
  e("backprop", "Backpropagation", "Computing the gradient of the loss for every weight in a network by applying the chain rule backwards through the layers.", "Bakåtpropagering", "Att räkna ut förlustens gradient för varje vikt i ett nät genom att använda kedjeregeln baklänges genom lagren."),
  e("baseline", "Baseline", "A simple model or rule that more advanced models are compared with.", "Baslinje", "En enkel modell eller regel som mer avancerade modeller jämförs med."),
  e("bias-term", "Bias (term)", "The constant added to a weighted sum; the intercept of a linear model.", "Bias (term)", "Konstanten som läggs till en viktad summa; interceptet i en linjär modell."),
  e("bias-error", "Bias (error)", "Systematic error from a model that is too simple for the pattern; leads to underfitting.", "Bias (systematiskt fel)", "Systematiskt fel hos en modell som är för enkel för mönstret; leder till underanpassning."),
  e("boosting", "Boosting", "Building models one after another, each concentrating on the errors of the earlier ones, and adding them together.", "Boosting", "Att bygga modeller efter varandra, där varje koncentrerar sig på de tidigares fel, och lägga ihop dem."),
  e("centroid", "Centroid", "The centre of a cluster: the mean of its points.", "Centroid", "Mittpunkten i ett kluster: medelvärdet av dess punkter."),
  e("classification", "Classification", "Predicting a category.", "Klassificering", "Att förutsäga en kategori."),
  e("clustering", "Clustering", "Grouping unlabelled points so that points in the same group are similar.", "Klustring", "Att gruppera punkter utan etiketter så att punkter i samma grupp liknar varandra."),
  e("cnn", "Convolutional neural network (CNN)", "A network whose layers slide small filters with shared weights over the input; standard for images.", "Faltningsnät (CNN)", "Ett nät vars lager för små filter med delade vikter över indata; standard för bilder."),
  e("confusion-matrix", "Confusion matrix", "A table of predicted against actual classes: true and false positives and negatives.", "Förväxlingsmatris", "En tabell över förutsagda mot verkliga klasser: sanna och falska positiva och negativa."),
  e("cross-validation", "Cross-validation", "Training and validating several times on different parts of the training data and averaging the scores.", "Korsvalidering", "Att träna och validera flera gånger på olika delar av träningsdata och ta medelvärdet av resultaten."),
  e("leakage", "Data leakage", "Information that will not exist at prediction time slipping into training, giving results that are too good.", "Dataläckage", "Information som inte finns när modellen används slinker in i träningen och ger för bra resultat."),
  e("decision-boundary", "Decision boundary", "The border between the areas where a classifier predicts different classes.", "Beslutsgräns", "Gränsen mellan de områden där en klassificerare förutsäger olika klasser."),
  e("decision-tree", "Decision tree", "A model that predicts by asking a sequence of yes/no questions about the features.", "Beslutsträd", "En modell som förutsäger genom att ställa en följd av ja/nej-frågor om särdragen."),
  e("deep-learning", "Deep learning", "Machine learning with neural networks that have many layers.", "Djupinlärning", "Maskininlärning med neuronnät som har många lager."),
  e("early-stopping", "Early stopping", "Stopping training when the loss on validation data no longer improves.", "Tidigt stopp", "Att avbryta träningen när förlusten på valideringsdata inte längre förbättras."),
  e("ensemble", "Ensemble", "Several models whose predictions are combined.", "Ensemble", "Flera modeller vars förutsägelser vägs samman."),
  e("entropy", "Entropy", "An impurity measure for a tree node: −Σ p·log₂(p) over the classes.", "Entropi", "Ett mått på orenhet i en trädnod: −Σ p·log₂(p) över klasserna."),
  e("epoch", "Epoch", "One pass over the whole training set during training.", "Epok", "Ett varv genom hela träningsmängden under träningen."),
  e("f1", "F1 score", "The harmonic mean of precision and recall.", "F1-värde", "Det harmoniska medelvärdet av precision och täckning."),
  e("feature", "Feature", "An input column that the model may use to predict.", "Särdrag", "En indatakolumn som modellen får använda för att förutsäga."),
  e("gini", "Gini impurity", "An impurity measure for a tree node: 1 − Σ p² over the classes.", "Gini-orenhet", "Ett mått på orenhet i en trädnod: 1 − Σ p² över klasserna."),
  e("gradient", "Gradient", "The derivatives of the loss with respect to every parameter; it points where the loss rises fastest.", "Gradient", "Förlustens derivator med avseende på varje parameter; den pekar dit förlusten stiger snabbast."),
  e("gradient-descent", "Gradient descent", "Lowering the loss by repeatedly moving the parameters a small step against the gradient.", "Gradientnedstigning", "Att sänka förlusten genom att upprepade gånger flytta parametrarna ett litet steg mot gradienten."),
  e("grid-search", "Grid search", "Trying every combination of listed hyperparameter values and keeping the best by validation.", "Rutnätssökning", "Att pröva varje kombination av uppräknade hyperparametervärden och behålla den bästa enligt validering."),
  e("hidden-layer", "Hidden layer", "A layer of neurons between the input and the output of a network.", "Dolt lager", "Ett lager neuroner mellan indata och utdata i ett nät."),
  e("hyperparameter", "Hyperparameter", "A setting chosen before training, such as k, tree depth or regularisation strength.", "Hyperparameter", "En inställning som väljs före träningen, till exempel k, träddjup eller regulariseringsstyrka."),
  e("inertia", "Inertia", "In k-means: the sum of squared distances from the points to their centroids.", "Tröghet (inertia)", "I k-means: summan av de kvadrerade avstånden från punkterna till deras centroider."),
  e("kfold", "k-fold", "Cross-validation with the data cut into k parts, each used once for validation.", "k-delad korsvalidering", "Korsvalidering där data delas i k delar som var och en används en gång för validering."),
  e("kmeans", "k-means", "A clustering method that alternates between assigning points to the nearest centroid and moving the centroids.", "k-means", "En klustringsmetod som växlar mellan att tilldela punkter till närmaste centroid och att flytta centroiderna."),
  e("knn", "k-nearest neighbours", "Predicting from the k most similar training points.", "k närmaste grannar", "Att förutsäga utifrån de k mest lika träningspunkterna."),
  e("label", "Label", "The right answer for an example; what the model should predict.", "Etikett", "Det rätta svaret för ett exempel; det som modellen ska förutsäga."),
  e("llm", "Large language model", "A transformer trained on very large amounts of text to predict the next token.", "Stor språkmodell", "En transformer tränad på mycket stora mängder text för att förutsäga nästa token."),
  e("lasso", "Lasso (L1)", "Regularisation with a penalty on the absolute values of the weights; can make weights exactly zero.", "Lasso (L1)", "Regularisering med ett straff på vikternas absolutbelopp; kan göra vikter exakt noll."),
  e("learning-rate", "Learning rate", "How long each gradient descent step is.", "Inlärningstakt", "Hur långt varje steg i gradientnedstigningen är."),
  e("linear-regression", "Linear regression", "Predicting a number as a weighted sum of the features plus a constant.", "Linjär regression", "Att förutsäga ett tal som en viktad summa av särdragen plus en konstant."),
  e("log-loss", "Log loss", "The loss for predicted probabilities: the mean of −ln(probability given to the right class).", "Logaritmisk förlust", "Förlusten för förutsagda sannolikheter: medelvärdet av −ln(sannolikheten som gavs till rätt klass)."),
  e("logistic-regression", "Logistic regression", "A linear classifier that turns a weighted sum into a probability with the sigmoid function.", "Logistisk regression", "En linjär klassificerare som gör om en viktad summa till en sannolikhet med sigmoidfunktionen."),
  e("loss", "Loss function", "A measure of how wrong the model is; training makes it small.", "Förlustfunktion", "Ett mått på hur fel modellen har; träningen gör den liten."),
  e("mae", "MAE", "Mean absolute error: the average size of the errors.", "MAE", "Medelabsolutfel: felens genomsnittliga storlek."),
  e("mse", "MSE", "Mean squared error: the average of the squared errors.", "MSE", "Medelkvadratfel: medelvärdet av de kvadrerade felen."),
  e("minmax", "Min–max scaling", "Rescaling a feature to run from 0 to 1.", "Min–max-skalning", "Att skala om ett särdrag så att det går från 0 till 1."),
  e("model", "Model", "The result of training: a function from features to predictions.", "Modell", "Resultatet av träningen: en funktion från särdrag till förutsägelser."),
  e("neural-network", "Neural network", "Layers of simple units (neurons), each computing a weighted sum followed by an activation function.", "Neuronnät", "Lager av enkla enheter (neuroner) som var och en räknar ut en viktad summa följd av en aktiveringsfunktion."),
  e("one-hot", "One-hot encoding", "Representing a category as one 0/1 column per possible value.", "One-hot-kodning", "Att representera en kategori som en 0/1-kolumn per möjligt värde."),
  e("overfitting", "Overfitting", "Fitting the noise in the training data: good on training data, worse on new data.", "Överanpassning", "Att anpassa sig till bruset i träningsdata: bra på träningsdata, sämre på nya data."),
  e("parameter", "Parameter", "A number the model learns from the training data, such as a weight.", "Parameter", "Ett tal som modellen lär sig från träningsdata, till exempel en vikt."),
  e("pca", "PCA", "Principal component analysis: finding the directions along which the data varies the most.", "PCA", "Principalkomponentanalys: att hitta de riktningar längs vilka data varierar mest."),
  e("precision", "Precision", "Of the examples predicted positive, the share that really are positive.", "Precision", "Av de exempel som förutsades som positiva, andelen som verkligen är positiva."),
  e("r2", "R²", "One minus the model's squared error divided by that of always predicting the mean.", "R²", "Ett minus modellens kvadratfel delat med kvadratfelet för att alltid förutsäga medelvärdet."),
  e("random-forest", "Random forest", "Many decision trees trained on random samples of rows and features, whose votes are combined.", "Slumpskog", "Många beslutsträd tränade på slumpmässiga urval av rader och särdrag, vars röster vägs samman."),
  e("recall", "Recall", "Of the examples that really are positive, the share the model finds.", "Täckning (recall)", "Av de exempel som verkligen är positiva, andelen som modellen hittar."),
  e("regression", "Regression", "Predicting a number.", "Regression", "Att förutsäga ett tal."),
  e("regularisation", "Regularisation", "Holding a model back, usually by penalising large weights, to reduce overfitting.", "Regularisering", "Att hålla tillbaka en modell, oftast genom att straffa stora vikter, för att minska överanpassning."),
  e("reinforcement", "Reinforcement learning", "Learning which actions pay off from rewards and penalties.", "Förstärkningsinlärning", "Att lära sig vilka handlingar som lönar sig utifrån belöningar och straff."),
  e("ridge", "Ridge (L2)", "Regularisation with a penalty on the squared weights; shrinks them towards zero.", "Ridge (L2)", "Regularisering med ett straff på de kvadrerade vikterna; krymper dem mot noll."),
  e("rmse", "RMSE", "The square root of the mean squared error, in the unit of the target.", "RMSE", "Kvadratroten ur medelkvadratfelet, i målvariabelns enhet."),
  e("roc", "ROC curve", "True positive rate against false positive rate for every threshold.", "ROC-kurva", "Andelen sanna positiva mot andelen falska positiva för varje tröskelvärde."),
  e("seed", "Seed", "The starting value of a random number generator; the same seed gives the same numbers.", "Frö (seed)", "Startvärdet för en slumptalsgenerator; samma frö ger samma tal."),
  e("sigmoid", "Sigmoid", "The function 1 / (1 + e^(−z)), which maps any number to between 0 and 1.", "Sigmoid", "Funktionen 1 / (1 + e^(−z)), som avbildar vilket tal som helst på ett värde mellan 0 och 1."),
  e("standardisation", "Standardisation", "Rescaling a feature to mean 0 and standard deviation 1.", "Standardisering", "Att skala om ett särdrag till medelvärde 0 och standardavvikelse 1."),
  e("supervised", "Supervised learning", "Learning from examples that have right answers (labels).", "Övervakad inlärning", "Att lära sig från exempel som har rätta svar (etiketter)."),
  e("test-set", "Test set", "Data kept aside and used once, at the end, to estimate performance on new data.", "Testdata", "Data som läggs undan och används en gång, i slutet, för att uppskatta hur modellen klarar nya data."),
  e("threshold", "Threshold", "The score at or above which a classifier predicts the positive class.", "Tröskelvärde", "Den poäng vid eller över vilken en klassificerare förutsäger den positiva klassen."),
  e("training-set", "Training set", "The data the model is fitted on.", "Träningsdata", "De data som modellen anpassas på."),
  e("transformer", "Transformer", "A network architecture for sequences built on attention.", "Transformer", "En nätarkitektur för följder som bygger på uppmärksamhet (attention)."),
  e("underfitting", "Underfitting", "A model too simple to capture the pattern: bad on training and new data alike.", "Underanpassning", "En modell som är för enkel för att fånga mönstret: dålig på både träningsdata och nya data."),
  e("unsupervised", "Unsupervised learning", "Finding structure in data without labels.", "Oövervakad inlärning", "Att hitta struktur i data utan etiketter."),
  e("validation-set", "Validation set", "Data used to choose between models and hyperparameters.", "Valideringsdata", "Data som används för att välja mellan modeller och hyperparametrar."),
  e("variance-error", "Variance (error)", "How much a model changes with the particular training set; high variance leads to overfitting.", "Varians (fel)", "Hur mycket en modell ändras med just sina träningsdata; hög varians leder till överanpassning."),
  e("weight", "Weight", "A learned number that says how much an input counts.", "Vikt", "Ett inlärt tal som säger hur mycket ett indatavärde räknas."),
]);
