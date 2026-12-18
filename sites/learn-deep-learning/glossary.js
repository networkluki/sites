// Glossary: each entry has an English and a Swedish term and definition, and the module where
// the term is explained. Pure data plus the search used by the glossary view.

const G = (id, module, en, enDef, sv, svDef) => Object.freeze({ id, module, en: Object.freeze({ term: en, def: enDef }), sv: Object.freeze({ term: sv, def: svDef }) });

export const GLOSSARY = Object.freeze([
  G("activation", "activations", "Activation function", "A simple non-linear function applied to a neuron's weighted sum, such as ReLU or sigmoid.", "Aktiveringsfunktion", "En enkel icke-linjär funktion som tillämpas på en neurons viktade summa, till exempel ReLU eller sigmoid."),
  G("adam", "optimisers", "Adam", "An optimiser that combines momentum with a per-parameter step size, with bias correction for the first steps.", "Adam", "En optimerare som kombinerar momentum med en steglängd per parameter, med korrektion för de första stegen."),
  G("attention", "sequences", "Attention", "An operation in which each position computes weights over all positions and takes the weighted average of their vectors.", "Uppmärksamhet (attention)", "En operation där varje position beräknar vikter över alla positioner och tar det viktade medelvärdet av deras vektorer."),
  G("augmentation", "regularisation", "Data augmentation", "Creating varied copies of training examples (flipped, cropped, ...) that keep the same label.", "Dataaugmentering", "Att skapa varierade kopior av träningsexempel (speglade, beskurna …) som behåller samma etikett."),
  G("autoencoder", "generative", "Autoencoder", "A network that compresses its input to a short code and learns to rebuild the input from it.", "Autokodare (autoencoder)", "Ett nät som pressar ihop sin indata till en kort kod och lär sig att bygga upp indata igen utifrån den."),
  G("autograd", "backprop", "Automatic differentiation", "Software that records a computation and derives the gradients by the chain rule; called autograd in PyTorch.", "Automatisk derivering", "Programvara som spelar in en beräkning och tar fram gradienterna med kedjeregeln; heter autograd i PyTorch."),
  G("backprop", "backprop", "Backpropagation", "Computing the gradient of the loss with respect to every weight by applying the chain rule backwards through the network.", "Bakåtpropagering (backpropagation)", "Att beräkna förlustens gradient med avseende på varje vikt genom att tillämpa kedjeregeln baklänges genom nätet."),
  G("baseline", "intro", "Baseline", "A simple model or rule that a more complex model has to beat.", "Jämförelsemodell (baseline)", "En enkel modell eller regel som en mer komplicerad modell måste slå."),
  G("batch", "optimisers", "Batch", "The group of examples used for one gradient step; a mini-batch is a small random one.", "Batch", "Den grupp exempel som används för ett gradientsteg; en minibatch är en liten slumpmässig sådan."),
  G("batchnorm", "regularisation", "Batch normalisation", "A layer that rescales each feature to zero mean and unit variance over the batch, then applies a learnt scale and shift.", "Batchnormalisering", "Ett lager som skalar om varje särdrag till medelvärde noll och varians ett över batchen och sedan tillämpar en inlärd skala och förskjutning."),
  G("bias", "neuron", "Bias (of a neuron)", "The constant added to a neuron's weighted sum; it shifts where the neuron switches on.", "Bias (hos en neuron)", "Den konstant som läggs till en neurons viktade summa; den flyttar punkten där neuronen slår till."),
  G("biasdata", "responsible", "Bias (in data)", "A systematic skew in data or results, for example when a group is under-represented.", "Skevhet (bias i data)", "En systematisk snedvridning i data eller resultat, till exempel när en grupp är underrepresenterad."),
  G("chainrule", "backprop", "Chain rule", "The rule that the derivative of a composed function is the product of the derivatives of its steps.", "Kedjeregeln", "Regeln att derivatan av en sammansatt funktion är produkten av derivatorna av dess steg."),
  G("channel", "cnn", "Channel", "One of the stacked grids in an image tensor or feature map, such as red, green and blue.", "Kanal", "Ett av de staplade rutnäten i en bildtensor eller särdragskarta, till exempel rött, grönt och blått."),
  G("graph", "backprop", "Computation graph", "A computation drawn as nodes (operations) and edges (values flowing between them).", "Beräkningsgraf", "En beräkning ritad som noder (operationer) och kanter (värden som flödar mellan dem)."),
  G("context", "transformers", "Context window", "The largest number of tokens a language model can read at once.", "Kontextfönster", "Det största antalet token som en språkmodell kan läsa på en gång."),
  G("convolution", "cnn", "Convolution", "Sliding a small kernel of weights over an image and summing the products at each position.", "Faltning (convolution)", "Att dra en liten kärna av vikter över en bild och summera produkterna i varje läge."),
  G("crossentropy", "loss", "Cross-entropy", "The loss for classification: minus the logarithm of the probability given to the correct class.", "Korsentropi (cross-entropy)", "Förlusten för klassificering: minus logaritmen av sannolikheten som gavs den rätta klassen."),
  G("diffusion", "generative", "Diffusion model", "A generative model that learns to remove noise step by step and generates by starting from pure noise.", "Diffusionsmodell", "En generativ modell som lär sig ta bort brus steg för steg och genererar genom att börja från rent brus."),
  G("dropout", "regularisation", "Dropout", "Randomly setting activations to zero during training so that the network cannot rely on single neurons.", "Dropout", "Att slumpmässigt sätta aktiveringar till noll under träningen så att nätet inte kan förlita sig på enskilda neuroner."),
  G("dyingrelu", "activations", "Dying ReLU", "A ReLU neuron whose input is negative for all examples; its gradient is zero and it stops learning.", "Död ReLU-neuron", "En ReLU-neuron vars indata är negativ för alla exempel; gradienten är noll och den slutar lära sig."),
  G("earlystopping", "regularisation", "Early stopping", "Stopping training when the validation loss no longer improves, and keeping the best model.", "Tidig stoppning (early stopping)", "Att avbryta träningen när valideringsförlusten inte längre förbättras, och behålla den bästa modellen."),
  G("embedding", "sequences", "Embedding", "A learnt table that maps each token to a vector.", "Inbäddning (embedding)", "En inlärd tabell som avbildar varje token på en vektor."),
  G("epoch", "training", "Epoch", "One pass through the whole training set.", "Epok", "Ett varv genom hela träningsmängden."),
  G("exploding", "training", "Exploding gradients", "Gradients that grow without bound on their way back through many layers.", "Exploderande gradienter", "Gradienter som växer utan gräns på väg tillbaka genom många lager."),
  G("featuremap", "cnn", "Feature map", "The output grid of a convolution: where in the input the kernel's pattern occurs.", "Särdragskarta (feature map)", "Utdatarutnätet från en faltning: var i indata kärnans mönster förekommer."),
  G("finetuning", "transformers", "Fine-tuning", "Continuing the training of a pretrained model on a smaller, specific data set.", "Finjustering (fine-tuning)", "Att fortsätta träna en förtränad modell på en mindre, specifik datamängd."),
  G("forward", "loss", "Forward pass", "Computing the network's output from its input, layer by layer.", "Framåtpass", "Att beräkna nätets utdata från dess indata, lager för lager."),
  G("gan", "generative", "GAN", "Generative adversarial network: a generator and a discriminator trained against each other.", "GAN", "Generativt motståndarnät: en generator och en diskriminator som tränas mot varandra."),
  G("gelu", "activations", "GELU", "The activation z·Φ(z), a smooth relative of ReLU that is common in transformers.", "GELU", "Aktiveringen z·Φ(z), en mjuk släkting till ReLU som är vanlig i transformrar."),
  G("generalisation", "regularisation", "Generalisation", "How well a model performs on data it was not trained on.", "Generalisering", "Hur bra en modell klarar data som den inte har tränats på."),
  G("gradient", "backprop", "Gradient", "The derivatives of the loss with respect to all parameters; it points in the direction of steepest increase.", "Gradient", "Förlustens derivator med avseende på alla parametrar; den pekar i den riktning där förlusten ökar snabbast."),
  G("gradientdescent", "optimisers", "Gradient descent", "Repeatedly moving the parameters a small step against the gradient to reduce the loss.", "Gradientnedstigning (gradient descent)", "Att upprepade gånger flytta parametrarna ett litet steg mot gradientens riktning för att minska förlusten."),
  G("hiddenlayer", "neuron", "Hidden layer", "A layer between the input and the output of a network.", "Dolt lager", "Ett lager mellan nätets indata och utdata."),
  G("init", "training", "Initialisation", "How the weights are chosen before training; Xavier and He initialisation scale them to the layer sizes.", "Initialisering", "Hur vikterna väljs före träningen; Xavier- och He-initialisering skalar dem efter lagrens storlek."),
  G("kernel", "cnn", "Kernel (filter)", "The small grid of weights that a convolution slides over its input.", "Kärna (filter)", "Det lilla rutnät av vikter som en faltning drar över sin indata."),
  G("layer", "neuron", "Layer", "A group of neurons applied to the same input, computed as one matrix product.", "Lager", "En grupp neuroner som arbetar på samma indata, beräknad som en matrisprodukt."),
  G("layernorm", "regularisation", "Layer normalisation", "Normalising across the features of each example; independent of the batch and standard in transformers.", "Lagernormalisering", "Normalisering över särdragen i varje exempel; oberoende av batchen och standard i transformrar."),
  G("leakage", "responsible", "Data leakage", "Information from the test data reaching the model during training, making results look too good.", "Dataläckage", "Att information från testdata når modellen under träningen, så att resultaten ser för bra ut."),
  G("learningrate", "optimisers", "Learning rate", "The step size of the optimiser; the most important setting to tune.", "Inlärningshastighet (learning rate)", "Optimerarens steglängd; den viktigaste inställningen att justera."),
  G("logits", "loss", "Logits", "The raw scores a classifier produces before softmax.", "Logits", "De råa poäng som en klassificerare ger före softmax."),
  G("loss", "loss", "Loss function", "A function that measures with one number how wrong a prediction is.", "Förlustfunktion (loss function)", "En funktion som med ett enda tal mäter hur fel en förutsägelse är."),
  G("mlp", "training", "MLP", "Multilayer perceptron: a network of fully connected layers with activations between them.", "MLP", "Flerlagersperceptron: ett nät av fullt kopplade lager med aktiveringar emellan."),
  G("momentum", "optimisers", "Momentum", "Keeping a running sum of past gradients so that steady directions build up speed.", "Momentum", "Att hålla en löpande summa av tidigare gradienter så att stadiga riktningar bygger upp fart."),
  G("mse", "loss", "Mean squared error", "The average of the squared differences between predictions and targets.", "Medelkvadratfel (MSE)", "Medelvärdet av de kvadrerade skillnaderna mellan förutsägelser och mål."),
  G("neuron", "neuron", "Neuron", "A unit that computes a weighted sum of its inputs plus a bias and applies an activation function.", "Neuron", "En enhet som beräknar en viktad summa av sina indata plus en bias och tillämpar en aktiveringsfunktion."),
  G("network", "intro", "Neural network", "A model built from layers of neurons whose weights are learnt from data.", "Neuronnät (neural network)", "En modell uppbyggd av lager av neuroner vars vikter lärs in från data."),
  G("optimiser", "optimisers", "Optimiser", "The rule that turns gradients into parameter updates, such as SGD or Adam.", "Optimerare", "Den regel som gör om gradienter till parameteruppdateringar, till exempel SGD eller Adam."),
  G("overfitting", "training", "Overfitting", "Fitting the training data, noise included, so closely that performance on new data gets worse.", "Överanpassning (overfitting)", "Att anpassa sig så nära träningsdata, bruset inräknat, att resultatet på nya data blir sämre."),
  G("padding", "cnn", "Padding", "A border of zeros added around an input before a convolution.", "Utfyllnad (padding)", "En ram av nollor som läggs runt indata före en faltning."),
  G("pooling", "cnn", "Pooling", "Summarising each small window of a feature map by its maximum or mean.", "Pooling", "Att sammanfatta varje litet fönster i en särdragskarta med dess största värde eller medelvärde."),
  G("pretraining", "transformers", "Pretraining", "Training a general model on very large amounts of data before adapting it to specific tasks.", "Förträning (pretraining)", "Att träna en allmän modell på mycket stora datamängder innan den anpassas till specifika uppgifter."),
  G("regularisation", "regularisation", "Regularisation", "Any technique that discourages a model from memorising its training data.", "Regularisering", "Varje teknik som motverkar att en modell lär sig sina träningsdata utantill."),
  G("relu", "activations", "ReLU", "Rectified linear unit: max(0, z), the usual default activation for hidden layers.", "ReLU", "Rectified linear unit: max(0, z), det vanliga förstahandsvalet för dolda lager."),
  G("representation", "intro", "Representation learning", "Letting the model learn useful features from raw data instead of designing them by hand.", "Representationsinlärning", "Att låta modellen lära sig användbara särdrag ur rådata i stället för att utforma dem för hand."),
  G("residual", "transformers", "Residual connection", "Adding a block's input to its output, which gives gradients a short path through deep networks.", "Residualkoppling", "Att addera ett blocks indata till dess utdata, vilket ger gradienterna en kort väg genom djupa nät."),
  G("rnn", "sequences", "RNN", "Recurrent neural network: reads a sequence step by step while updating a hidden state.", "RNN", "Återkopplat neuronnät: läser en sekvens steg för steg och uppdaterar ett dolt tillstånd."),
  G("saturation", "activations", "Saturation", "The flat regions of sigmoid and tanh, where the derivative is nearly zero.", "Mättnad", "De platta delarna av sigmoid och tanh, där derivatan är nästan noll."),
  G("schedule", "optimisers", "Learning-rate schedule", "A plan for changing the learning rate during training, such as warm-up or cosine decay.", "Schema för inlärningshastigheten", "En plan för hur inlärningshastigheten ändras under träningen, till exempel uppvärmning eller cosinussänkning."),
  G("selfattention", "transformers", "Self-attention", "Attention in which queries, keys and values all come from the same sequence.", "Självuppmärksamhet (self-attention)", "Uppmärksamhet där frågor, nycklar och värden alla kommer från samma sekvens."),
  G("sgd", "optimisers", "SGD", "Stochastic gradient descent: gradient descent with the gradient estimated on a random mini-batch.", "SGD", "Stokastisk gradientnedstigning: gradientnedstigning där gradienten uppskattas på en slumpmässig minibatch."),
  G("sigmoid", "activations", "Sigmoid", "The function 1 / (1 + e^(−z)), which maps any number to the range 0 to 1.", "Sigmoid", "Funktionen 1 / (1 + e^(−z)), som avbildar vilket tal som helst på intervallet 0 till 1."),
  G("softmax", "loss", "Softmax", "A function that turns a vector of scores into probabilities that sum to 1.", "Softmax", "En funktion som gör om en vektor av poäng till sannolikheter som summerar till 1."),
  G("stride", "cnn", "Stride", "How far the kernel moves between positions in a convolution or pooling layer.", "Steglängd (stride)", "Hur långt kärnan flyttas mellan lägena i ett faltnings- eller poolinglager."),
  G("temperature", "transformers", "Temperature", "A number that divides the logits before softmax: below 1 sharpens the distribution, above 1 flattens it.", "Temperatur", "Ett tal som delar logits före softmax: under 1 gör fördelningen spetsigare, över 1 plattare."),
  G("tensor", "neuron", "Tensor", "An array of numbers with any number of axes; its shape lists the size along each axis.", "Tensor", "En uppsättning tal med valfritt antal axlar; formen anger storleken längs varje axel."),
  G("token", "sequences", "Token", "A unit of text, often a word or a piece of a word, that a language model reads and predicts.", "Token", "En textenhet, ofta ett ord eller en del av ett ord, som en språkmodell läser och förutsäger."),
  G("topk", "transformers", "Top-k sampling", "Sampling the next token from only the k most probable candidates.", "Top-k-sampling", "Att dra nästa token bland enbart de k mest sannolika kandidaterna."),
  G("transformer", "transformers", "Transformer", "An architecture built from stacked blocks of self-attention and feed-forward layers.", "Transformer", "En arkitektur uppbyggd av staplade block med självuppmärksamhet och framåtkopplade lager."),
  G("underfitting", "training", "Underfitting", "A model too simple or too little trained to capture the pattern, even on the training data.", "Underanpassning (underfitting)", "En modell som är för enkel eller för lite tränad för att fånga mönstret, även på träningsdata."),
  G("validation", "training", "Validation set", "Data held back from training and used to compare models and settings.", "Valideringsdata", "Data som hålls undan från träningen och används för att jämföra modeller och inställningar."),
  G("vanishing", "training", "Vanishing gradients", "Gradients that shrink towards zero on their way back through many layers.", "Försvinnande gradienter", "Gradienter som krymper mot noll på väg tillbaka genom många lager."),
  G("weight", "neuron", "Weight", "A learnt number that scales one input of a neuron.", "Vikt", "Ett inlärt tal som skalar en av en neurons indata."),
  G("weightdecay", "regularisation", "Weight decay", "A penalty on large weights that pulls every weight a little towards zero in each step.", "Viktavklingning (weight decay)", "Ett straff på stora vikter som drar varje vikt en aning mot noll i varje steg."),
]);

export const MAX_GLOSSARY_QUERY = 60;

/** Lower case without diacritics, so that "karna" finds "kärna" and "faltning" finds "Faltning". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Entries matching every word of the query in either language's term or definition, sorted by
 * the term in the given language. An empty query returns everything.
 */
export function searchGlossary(query, lang = "en") {
  const words = fold(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY)).split(/\s+/).filter(Boolean);
  const key = lang === "sv" ? "sv" : "en";
  return GLOSSARY.filter((entry) => {
    const hay = fold(`${entry.en.term} ${entry.en.def} ${entry.sv.term} ${entry.sv.def}`);
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => a[key].term.localeCompare(b[key].term, key));
}
