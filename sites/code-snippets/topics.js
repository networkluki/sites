// The topics in learning order, grouped, with a short explanation in English and Swedish. The
// data files (data/*.txt) have one entry per topic and language.

const L = (en, sv) => Object.freeze({ en, sv });

export const GROUPS = Object.freeze([
  { id: "start", file: "start", title: L("Getting started", "Kom igång") },
  { id: "values", file: "values", title: L("Values", "Värden") },
  { id: "text", file: "text", title: L("Text", "Text") },
  { id: "control", file: "control", title: L("Control flow", "Styrflöde") },
  { id: "functions", file: "functions", title: L("Functions", "Funktioner") },
  { id: "collections", file: "collections", title: L("Collections", "Samlingar") },
  { id: "types", file: "types", title: L("Types and objects", "Typer och objekt") },
  { id: "errors", file: "errors", title: L("Errors", "Fel") },
  { id: "io", file: "io", title: L("Input and output", "In- och utmatning") },
  { id: "organisation", file: "organisation", title: L("Organising code", "Organisera kod") },
  { id: "further", file: "further", title: L("A bit further", "Lite längre") },
].map((g) => Object.freeze(g)));

export const TOPICS = Object.freeze([
  {
    id: "hello",
    group: "start",
    title: L("Hello world and comments", "Hej världen och kommentarer"),
    text: L(
      "The smallest complete program: print one line. It also shows the comment styles – line comments, block comments and documentation comments. See \"How to run\" under each snippet for the command that runs it.",
      "Det minsta fullständiga programmet: skriv ut en rad. Här syns också kommentarerna – radkommentarer, blockkommentarer och dokumentationskommentarer. Under \"Så kör du\" vid varje kodsnutt står kommandot som kör den.",
    ),
    keywords: L("print output comment docstring main entry point", "skriv ut utskrift kommentar huvudprogram startpunkt"),
  },
  {
    id: "variables",
    group: "values",
    title: L("Variables and constants", "Variabler och konstanter"),
    text: L(
      "A variable names a value that may change; a constant cannot be reassigned. Statically typed languages infer the type from the value or let you write it out.",
      "En variabel namnger ett värde som kan ändras; en konstant kan inte tilldelas igen. Statiskt typade språk härleder typen från värdet eller låter dig skriva ut den.",
    ),
    keywords: L("let const var val final assignment mutable immutable", "tilldelning föränderlig oföränderlig let const var"),
  },
  {
    id: "types",
    group: "values",
    title: L("Basic types and conversion", "Grundtyper och typomvandling"),
    text: L(
      "Integers, floating-point numbers, booleans and strings, how to find a value's type, and how to convert between text and numbers – including what happens when the text is not a number.",
      "Heltal, flyttal, booleska värden och strängar, hur du tar reda på ett värdes typ och hur du omvandlar mellan text och tal – även vad som händer när texten inte är ett tal.",
    ),
    keywords: L("int float string cast parse convert typeof type check", "heltal flyttal sträng omvandla tolka typkontroll"),
  },
  {
    id: "numbers",
    group: "values",
    title: L("Numbers and math", "Tal och matematik"),
    text: L(
      "Integer division and remainder differ between languages, especially for negative numbers. Also: rounding, powers, square roots, and what happens when an integer gets too big.",
      "Heltalsdivision och rest skiljer sig mellan språken, särskilt för negativa tal. Dessutom: avrundning, potenser, kvadratrötter och vad som händer när ett heltal blir för stort.",
    ),
    keywords: L("division modulo remainder round floor pow sqrt overflow math", "division modulo rest avrunda potens kvadratrot spill matte"),
  },
  {
    id: "booleans",
    group: "values",
    title: L("Booleans and comparison", "Booleska värden och jämförelser"),
    text: L(
      "True and false, the logical operators, and comparing values. Watch out for which values count as false (\"truthy\" and \"falsy\") and for equality that converts types.",
      "Sant och falskt, de logiska operatorerna och att jämföra värden. Se upp med vilka värden som räknas som falska (\"truthy\" och \"falsy\") och med likhet som omvandlar typer.",
    ),
    keywords: L("true false and or not equality truthy falsy compare", "sant falskt och eller inte likhet jämför"),
  },
  {
    id: "null",
    group: "values",
    title: L("Null and optional values", "Null och valfria värden"),
    text: L(
      "How a language says \"no value\": null, nil, None, or an Option/optional type that forces you to handle the missing case. Includes default values for missing data.",
      "Hur ett språk säger \"inget värde\": null, nil, None eller en Option-typ som tvingar dig att hantera fallet där värdet saknas. Även standardvärden när något saknas.",
    ),
    keywords: L("null nil none undefined option optional maybe default coalescing", "null nil none saknas option valfritt standardvärde"),
  },
  {
    id: "strings",
    group: "text",
    title: L("Strings", "Strängar"),
    text: L(
      "Length, joining, interpolation, slicing and single characters. Strings are immutable in most of these languages. Length can mean bytes, UTF-16 units or characters – \"é\" is one character but two bytes in UTF-8.",
      "Längd, sammanfogning, interpolering, delsträngar och enskilda tecken. Strängar är oföränderliga i de flesta av språken. Längd kan betyda byte, UTF-16-enheter eller tecken – \"é\" är ett tecken men två byte i UTF-8.",
    ),
    keywords: L("string length concat interpolation format substring slice unicode bytes characters utf-8", "sträng längd sammanfoga interpolering delsträng tecken byte unicode utf-8"),
  },
  {
    id: "string-ops",
    group: "text",
    title: L("Split, join, trim, case and replace", "Dela, foga, trimma, skiftläge och ersätt"),
    text: L(
      "The everyday string operations: split into parts, join parts, remove surrounding spaces, change case, search and replace.",
      "Vardagens strängoperationer: dela i delar, foga ihop delar, ta bort omgivande blanksteg, byta skiftläge, söka och ersätta.",
    ),
    keywords: L("split join trim strip upper lower replace contains find index starts", "dela foga trimma versaler gemener ersätt innehåller sök"),
  },
  {
    id: "conditionals",
    group: "control",
    title: L("If, else and conditional expressions", "If, else och villkorsuttryck"),
    text: L(
      "Choosing between branches with if/else, and choosing between two values with a conditional expression (the ternary operator, or if as an expression).",
      "Att välja gren med if/else, och att välja mellan två värden med ett villkorsuttryck (ternära operatorn, eller if som uttryck).",
    ),
    keywords: L("if else elif ternary conditional expression", "om annars villkor ternär villkorsuttryck"),
  },
  {
    id: "switch",
    group: "control",
    title: L("Switch and pattern matching", "Switch och mönstermatchning"),
    text: L(
      "Choosing a branch by value: switch, match, when or case. Some languages fall through to the next case unless you stop them; modern ones match patterns and must cover every case.",
      "Att välja gren efter värde: switch, match, when eller case. I vissa språk faller körningen vidare till nästa fall om du inte stoppar den; moderna språk matchar mönster och måste täcka alla fall.",
    ),
    keywords: L("switch case match when pattern matching fallthrough", "switch case match when mönstermatchning"),
  },
  {
    id: "loops",
    group: "control",
    title: L("Loops", "Loopar"),
    text: L(
      "Counting loops, while loops and loops over a collection, with break to stop and continue to skip to the next round.",
      "Räkneloopar, while-loopar och loopar över en samling, med break för att avbryta och continue för att hoppa till nästa varv.",
    ),
    keywords: L("for while loop iterate range break continue each", "for while loop upprepa range break continue varje"),
  },
  {
    id: "functions",
    group: "functions",
    title: L("Functions and parameters", "Funktioner och parametrar"),
    text: L(
      "Defining a function, parameters, default or optional arguments, and returning a value – or several values where the language makes that idiomatic.",
      "Att definiera en funktion, parametrar, standardvärden eller valfria argument, och att returnera ett värde – eller flera värden där språket gör det naturligt.",
    ),
    keywords: L("function def fn func method parameter argument default return multiple values tuple", "funktion parameter argument standardvärde returnera flera värden"),
  },
  {
    id: "recursion",
    group: "functions",
    title: L("Recursion", "Rekursion"),
    text: L(
      "A function that calls itself, with a base case that stops it. Deep recursion can overflow the call stack, so loops are often preferred for long inputs.",
      "En funktion som anropar sig själv, med ett basfall som stoppar den. Djup rekursion kan fylla anropsstacken, så loopar föredras ofta för långa indata.",
    ),
    keywords: L("recursion recursive factorial fibonacci base case stack", "rekursion rekursiv fakultet fibonacci basfall stack"),
  },
  {
    id: "closures",
    group: "functions",
    title: L("Lambdas and closures", "Lambdor och closures"),
    text: L(
      "Anonymous functions that can be stored in variables and passed to other functions. A closure remembers variables from the place where it was created.",
      "Anonyma funktioner som kan sparas i variabler och skickas till andra funktioner. En closure kommer ihåg variabler från platsen där den skapades.",
    ),
    keywords: L("lambda closure anonymous function arrow higher-order callback", "lambda closure anonym funktion pilfunktion högre ordning callback"),
  },
  {
    id: "lists",
    group: "collections",
    title: L("Arrays and lists", "Arrayer och listor"),
    text: L(
      "An ordered collection: create it, read and change items by index, add and remove items, get the length, loop over it and sort it. Indexes start at 0 – except in Lua, where they start at 1.",
      "En ordnad samling: skapa den, läs och ändra element via index, lägg till och ta bort, ta reda på längden, loopa och sortera. Index börjar på 0 – utom i Lua, där de börjar på 1.",
    ),
    keywords: L("array list vector slice append push pop remove index length sort", "array lista vektor lägg till ta bort index längd sortera"),
  },
  {
    id: "list-ops",
    group: "collections",
    title: L("Map, filter and reduce", "Map, filter och reduce"),
    text: L(
      "Transforming a collection without writing the loop yourself: map changes every item, filter keeps some, reduce combines them into one value.",
      "Att bearbeta en samling utan att skriva loopen själv: map ändrar varje element, filter behåller vissa, reduce slår ihop dem till ett värde.",
    ),
    keywords: L("map filter reduce fold sum stream linq comprehension functional", "map filter reduce fold summa ström funktionell"),
  },
  {
    id: "maps",
    group: "collections",
    title: L("Dictionaries and maps", "Ordböcker och mappar"),
    text: L(
      "Key–value collections: add, look up, check for a key, remove and loop over the pairs. Some keep insertion order, others do not – sort the keys when order matters.",
      "Samlingar av nyckel–värde-par: lägg till, slå upp, kontrollera en nyckel, ta bort och loopa över paren. Vissa behåller ordningen de lades in i, andra inte – sortera nycklarna när ordningen spelar roll.",
    ),
    keywords: L("dictionary dict map hash hashmap object key value lookup", "ordbok mappning hashtabell nyckel värde uppslag"),
  },
  {
    id: "sets",
    group: "collections",
    title: L("Sets", "Mängder"),
    text: L(
      "A collection without duplicates, with fast membership tests and the set operations union, intersection and difference.",
      "En samling utan dubbletter, med snabb kontroll av medlemskap och mängdoperationerna union, snitt och differens.",
    ),
    keywords: L("set unique distinct union intersection difference membership", "mängd unik dubbletter union snitt differens"),
  },
  {
    id: "tuples",
    group: "collections",
    title: L("Tuples and records", "Tupler och poster"),
    text: L(
      "Small fixed groups of values, and records: lightweight data types with named fields, equality by value and a readable text form.",
      "Små fasta grupper av värden, och poster: lätta datatyper med namngivna fält, likhet efter värde och en läsbar textform.",
    ),
    keywords: L("tuple record data class struct destructuring pair named", "tupel post dataklass struct destrukturering par"),
  },
  {
    id: "classes",
    group: "types",
    title: L("Classes, structs and methods", "Klasser, structar och metoder"),
    text: L(
      "Grouping data with the functions that work on it: a type with fields, a constructor that sets them up, and methods.",
      "Att samla data med funktionerna som arbetar på den: en typ med fält, en konstruktor som ställer in dem, och metoder.",
    ),
    keywords: L("class struct object constructor method field property self this", "klass struct objekt konstruktor metod fält egenskap"),
  },
  {
    id: "inheritance",
    group: "types",
    title: L("Inheritance and composition", "Arv och komposition"),
    text: L(
      "Reusing behaviour: a subclass extends a base class and overrides methods, or a type contains another type and delegates to it. Go and Rust have no inheritance, so they use composition.",
      "Att återanvända beteende: en subklass utökar en basklass och skriver över metoder, eller en typ innehåller en annan typ och delegerar till den. Go och Rust saknar arv och använder komposition.",
    ),
    keywords: L("inheritance extends override super subclass composition embedding delegate", "arv utöka skriv över super subklass komposition"),
  },
  {
    id: "interfaces",
    group: "types",
    title: L("Interfaces, traits and protocols", "Gränssnitt, traits och protokoll"),
    text: L(
      "Describing what a type can do, so different types can be used the same way (polymorphism).",
      "Att beskriva vad en typ kan göra, så att olika typer kan användas på samma sätt (polymorfism).",
    ),
    keywords: L("interface trait protocol abstract polymorphism duck typing implements", "gränssnitt trait protokoll abstrakt polymorfism"),
  },
  {
    id: "enums",
    group: "types",
    title: L("Enums", "Uppräkningar (enum)"),
    text: L(
      "A type with a fixed set of named values. In some languages each value can also carry data or methods.",
      "En typ med en fast uppsättning namngivna värden. I vissa språk kan varje värde också bära data eller metoder.",
    ),
    keywords: L("enum enumeration constant variant sum type", "enum uppräkning konstant variant"),
  },
  {
    id: "errors",
    group: "errors",
    title: L("Errors and exceptions", "Fel och undantag"),
    text: L(
      "Handling something that went wrong: exceptions with try/catch/finally, or errors as return values (Go's error, Rust's Result), plus your own error type.",
      "Att hantera något som gått fel: undantag med try/catch/finally, eller fel som returvärden (Gos error, Rusts Result), plus en egen feltyp.",
    ),
    keywords: L("error exception try catch except finally throw raise result panic custom", "fel undantag try catch finally kasta result panik egen feltyp"),
  },
  {
    id: "printing",
    group: "io",
    title: L("Printing and formatting", "Utskrift och formatering"),
    text: L(
      "Printing to standard output and standard error, and formatting numbers: decimals, padding, alignment and thousands.",
      "Att skriva till standard ut och standard fel, och att formatera tal: decimaler, utfyllnad, justering och tusental.",
    ),
    keywords: L("print printf format padding align decimals stderr output", "skriv ut printf formatera utfyllnad justera decimaler stderr"),
  },
  {
    id: "args",
    group: "io",
    title: L("Command-line arguments", "Kommandoradsargument"),
    text: L(
      "Reading the words written after the program name when it is started. The examples run as: program Ada Lovelace.",
      "Att läsa orden som skrivs efter programnamnet när det startas. Exemplen körs som: program Ada Lovelace.",
    ),
    keywords: L("command line arguments argv args parameters", "kommandorad argument argv parametrar"),
  },
  {
    id: "stdin",
    group: "io",
    title: L("Reading from standard input", "Läsa från standard in"),
    text: L(
      "Reading a line that the user types (or that another program sends through a pipe). The examples get \"Ada\" as input.",
      "Att läsa en rad som användaren skriver (eller som ett annat program skickar genom ett rör). Exemplen får \"Ada\" som indata.",
    ),
    keywords: L("input stdin read line scanner readline prompt keyboard", "inmatning stdin läs rad tangentbord"),
  },
  {
    id: "files",
    group: "io",
    title: L("Reading and writing files", "Läsa och skriva filer"),
    text: L(
      "Writing a text file, adding to it and reading it back line by line, closing the file even when something fails.",
      "Att skriva en textfil, lägga till i den och läsa tillbaka den rad för rad, och stänga filen även om något går fel.",
    ),
    keywords: L("file read write append open close lines path", "fil läsa skriva lägg till öppna stäng rader sökväg"),
  },
  {
    id: "modules",
    group: "organisation",
    title: L("Modules and imports", "Moduler och importer"),
    text: L(
      "Splitting code into files and using it from another file, and importing from the standard library. The package manager commands for each language are under \"How to run\".",
      "Att dela upp kod i filer och använda den från en annan fil, och att importera från standardbiblioteket. Pakethanterarens kommandon för varje språk finns under \"Så kör du\".",
    ),
    keywords: L("module import include require package namespace export use", "modul importera paket namnrymd exportera"),
  },
  {
    id: "generics",
    group: "further",
    title: L("Generics and templates", "Generiska typer och mallar"),
    text: L(
      "Writing a function or type once for many types, with constraints on what the types must support. Dynamic languages get this without extra syntax (duck typing).",
      "Att skriva en funktion eller typ en gång för många typer, med krav på vad typerna måste klara. Dynamiska språk får detta utan extra syntax (duck typing).",
    ),
    keywords: L("generic template type parameter constraint bound duck typing", "generisk mall typparameter begränsning"),
  },
  {
    id: "json",
    group: "further",
    title: L("JSON", "JSON"),
    text: L(
      "Turning data into JSON text and back. Several languages need a library for this; the snippet names it.",
      "Att göra om data till JSON-text och tillbaka. Flera språk behöver ett bibliotek för det; kodsnutten säger vilket.",
    ),
    keywords: L("json serialize deserialize parse stringify encode decode", "json serialisera tolka koda avkoda"),
  },
  {
    id: "regex",
    group: "further",
    title: L("Regular expressions", "Reguljära uttryck"),
    text: L(
      "Testing whether text matches a pattern, pulling out parts with groups, and replacing. The syntax is similar everywhere, but the details differ.",
      "Att testa om text matchar ett mönster, plocka ut delar med grupper och ersätta. Syntaxen är lik överallt, men detaljerna skiljer sig.",
    ),
    keywords: L("regex regular expression pattern match group replace", "regex reguljärt uttryck mönster matcha grupp ersätt"),
  },
  {
    id: "datetime",
    group: "further",
    title: L("Dates and times", "Datum och tid"),
    text: L(
      "Getting the current time, reading a date from text, adding days, the time between two dates, and formatting. Prefer ISO 8601 (2024-03-15) and UTC when storing times.",
      "Att hämta aktuell tid, läsa ett datum från text, lägga till dagar, tiden mellan två datum och formatering. Använd helst ISO 8601 (2024-03-15) och UTC när du sparar tider.",
    ),
    keywords: L("date time datetime now parse format duration timezone utc iso", "datum tid nu tolka formatera varaktighet tidszon utc iso"),
  },
  {
    id: "concurrency",
    group: "further",
    title: L("Concurrency", "Samtidighet"),
    text: L(
      "Doing several things at once – threads, goroutines or async/await – and waiting for all of them. Each snippet starts three tasks and collects their results in a fixed order.",
      "Att göra flera saker samtidigt – trådar, goroutiner eller async/await – och vänta in alla. Varje kodsnutt startar tre uppgifter och samlar resultaten i en fast ordning.",
    ),
    keywords: L("concurrency thread async await promise goroutine channel parallel task", "samtidighet tråd async await löfte goroutin kanal parallell uppgift"),
  },
].map((t) => Object.freeze(t)));

export const TOPIC_IDS = Object.freeze(TOPICS.map((t) => t.id));
export const TOPIC_BY_ID = Object.freeze(Object.fromEntries(TOPICS.map((t) => [t.id, t])));
export const DATA_FILES = Object.freeze(GROUPS.map((g) => g.file));
