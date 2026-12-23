// Sources: [id, title, publisher, url, how]. how says what was seen while the page was made: "read" is the
// abstract, "title" only the entry in PubMed (title, authors, year), "excerpt" a search excerpt, and
// "memory" general knowledge or a pointer that was not opened.
const doi = (x) => `https://doi.org/${x}`;
const ROWS = [
  ["code", "The Genetic Codes (tables 1 and 2)", "NCBI Taxonomy", "https://www.ncbi.nlm.nih.gov/Taxonomy/Utils/wprintgc.cgi", "excerpt"],
  ["openstax", "Biology 2e: DNA, genes and proteins, cell division, meiosis", "OpenStax", "https://openstax.org/details/books/biology-2e", "memory"],
  ["helix", "Nucleic acid double helix (right-handed, 10–10.5 pairs per turn)", "Wikipedia", "https://en.wikipedia.org/wiki/Nucleic_acid_double_helix", "excerpt"],
  ["burset", "Burset and others (2001): SpliceDB, canonical and non-canonical splice sites", "Nucleic Acids Research", doi("10.1093/nar/29.1.255"), "read"],
  ["ingolia", "Ingolia, Lareau, Weissman (2011): Ribosome profiling of mouse embryonic stem cells", "Cell", doi("10.1016/j.cell.2011.10.002"), "read"],
  ["kyte", "Kyte, Doolittle (1982): A simple method for displaying the hydropathic character of a protein", "Journal of Molecular Biology", doi("10.1016/0022-2836(82)90515-0"), "title"],
  ["hgvs", "HGVS Nomenclature: how to name changes in DNA and proteins", "Human Genome Organisation", "https://hgvs-nomenclature.org/", "memory"],
  ["clinvar", "HBB c.20A>T, p.Glu7Val", "ClinVar, NCBI", "https://www.ncbi.nlm.nih.gov/clinvar/variation/15333/", "excerpt"],
  ["ingram", "Ingram (1957): Gene mutations in human haemoglobin", "Nature", doi("10.1038/180326a0"), "title"],
  ["malaria", "Sickle cell trait and malaria", "U.S. CDC", "https://www.cdc.gov/malaria/about/biology/sickle_cell.html", "excerpt"],
  ["meselson", "Meselson, Stahl (1958): The replication of DNA in Escherichia coli", "PNAS", doi("10.1073/pnas.44.7.671"), "title"],
  ["tjio", "1955: 46 human chromosomes", "National Human Genome Research Institute", "https://www.genome.gov/25520285/online-education-kit-1955-a-46-human-chromosomes", "excerpt"],
  ["halldorsson", "Halldorsson and others (2019): Characterizing mutagenic effects of recombination through a sequence-level genetic map", "Science", doi("10.1126/science.aau1043"), "read"],
  ["mtdna", "Mitochondrial DNA", "MedlinePlus Genetics", "https://medlineplus.gov/genetics/chromosome/mitochondrial-dna", "excerpt"],
  ["anderson", "Anderson and others (1981): Sequence and organization of the human mitochondrial genome", "Nature, via PubMed", "https://pubmed.ncbi.nlm.nih.gov/7219534/", "excerpt"],
  ["wei", "Wei and others (2020): Nuclear-mitochondrial DNA segments resemble paternally inherited mitochondrial DNA in humans", "Nature Communications", doi("10.1038/s41467-020-15336-3"), "read"],
  ["mendel", "Laws of inheritance: Mendel’s crosses with two traits", "OpenStax", "https://openstax.org/books/biology-2e/pages/12-3-laws-of-inheritance", "excerpt"],
  ["abo", "Blood type inheritance, with the rare exceptions", "The Tech Interactive", "https://www.thetech.org/ask-a-geneticist/blood-type-inheritance", "excerpt"],
  ["eye", "Is eye color determined by genetics?", "MedlinePlus Genetics", "https://medlineplus.gov/genetics/understanding/traits/eyecolor", "excerpt"],
  ["simcoe", "Simcoe and others (2021): Genome-wide association study in almost 195,000 individuals identifies 50 previously unidentified genetic loci for eye color", "Science Advances", doi("10.1126/sciadv.abd1239"), "read"],
  ["tongue", "Myths of Human Genetics: Tongue rolling", "John H. McDonald, University of Delaware", "https://udel.edu/~mcdonald/mythtongueroll.html", "excerpt"],
  ["yengo", "Yengo and others (2022): A saturated map of common genetic variants associated with human height", "Nature", doi("10.1038/s41586-022-05275-y"), "read"],
  ["pcr", "Saiki and others (1985): Enzymatic amplification of beta-globin genomic sequences", "Science", doi("10.1126/science.2999980"), "read"],
  ["jeffreys", "Jeffreys, Wilson, Thein (1985): Hypervariable ‘minisatellite’ regions in human DNA", "Nature", doi("10.1038/314067a0"), "read"],
  ["str", "Core STR loci", "NIST STRBase", "https://strbase-archive.nist.gov/coreSTRs.htm", "excerpt"],
  ["sanger", "Sanger, Nicklen, Coulson (1977): DNA sequencing with chain-terminating inhibitors", "PNAS", doi("10.1073/pnas.74.12.5463"), "read"],
  ["jinek", "Jinek and others (2012): A programmable dual-RNA-guided DNA endonuclease in adaptive bacterial immunity", "Science", doi("10.1126/science.1225829"), "read"],
  ["casgevy", "FDA approves first gene therapies to treat patients with sickle cell disease (8 December 2023)", "U.S. FDA", "https://www.fda.gov/news-events/press-announcements/fda-approves-first-gene-therapies-treat-patients-sickle-cell-disease", "excerpt"],
  ["law", "Lag (2006:351) om genetisk integritet m.m.", "Lagen.nu", "https://lagen.nu/2006:351", "excerpt"],
  ["visscher", "Visscher and others (2006): Assumption-free estimation of heritability from genome-wide identity-by-descent sharing between full siblings", "PLoS Genetics", doi("10.1371/journal.pgen.0020041"), "read"],
  ["ancestry", "What is genetic ancestry testing?", "MedlinePlus Genetics", "https://medlineplus.gov/genetics/understanding/dtcgenetictesting/ancestrytesting", "excerpt"],
  ["erlich", "Erlich and others (2018): Identity inference of genomic data using long-range familial searches", "Science", doi("10.1126/science.aau4832"), "read"],
  ["gdpr", "GDPR, articles 4(13) and 9(1): genetic data", "GDPR.eu", "https://gdpr.eu/article-9-processing-special-categories-of-personal-data-prohibited/", "excerpt"],
  ["v1177", "Genetisk vägledning vid ärftlig sjukdom", "1177", "https://www.1177.se/Vastra-Gotaland/undersokning-behandling/undersokningar-och-provtagning/genetisk-vagledning-vid-arftlig-sjukdom/", "excerpt"],
  ["nurk", "Nurk and others (2022): The complete sequence of a human genome", "Science", doi("10.1126/science.abj6987"), "read"],
  ["piovesan", "Piovesan and others (2019): On the length, weight and GC content of the human genome", "BMC Research Notes", doi("10.1186/s13104-019-4137-z"), "read"],
  ["gencode", "Statistics about the human annotation (release 50)", "GENCODE", "https://www.gencodegenes.org/human/stats", "excerpt"],
  ["genomes", "The 1000 Genomes Project Consortium (2015): A global reference for human genetic variation", "Nature", doi("10.1038/nature15393"), "read"],
  ["jonsson", "Jónsson and others (2017): Parental influence on human germline de novo mutations in 1,548 trios from Iceland", "Nature", doi("10.1038/nature24018"), "read"],
  ["chimp", "Chimpanzee Sequencing and Analysis Consortium (2005): Initial sequence of the chimpanzee genome and comparison with the human genome", "Nature", doi("10.1038/nature04072"), "read"],
  ["chimp-nhgri", "New genome comparison finds chimps, humans very similar at the DNA level", "National Human Genome Research Institute", "https://www.genome.gov/15515096/2005-release-new-genome-comparison-finds-chimps-humans-very-similar-at-dna-level", "excerpt"],
  ["yoo", "Yoo and others (2025): Complete sequencing of ape genomes", "Nature", doi("10.1038/s41586-025-08816-3"), "read"],
  ["mouse", "Mouse Genome Sequencing Consortium (2002): Initial sequencing and comparative analysis of the mouse genome", "Nature", doi("10.1038/nature01262"), "read"],
  ["mouse-nhgri", "The importance of the mouse genome", "National Human Genome Research Institute", "https://www.genome.gov/10001345/importance-of-mouse-genome", "excerpt"],
  ["banana", "Do people and bananas really share 50 percent of the same DNA?", "HowStuffWorks", "https://science.howstuffworks.com/life/genetic/people-bananas-share-dna.htm", "excerpt"],
  ["fern", "Fernández and others (2024): A 160 Gbp fork fern genome shatters size record for eukaryotes", "iScience", doi("10.1016/j.isci.2024.109889"), "read"],
  ["speed", "Rate of translation in mouse cells (about 5.6 amino acids per second)", "BioNumbers", "https://bionumbers.hms.harvard.edu/bionumber.aspx?id=107952", "excerpt"],
  ["avery", "Avery, MacLeod, McCarty (1944): Studies on the chemical nature of the substance inducing transformation of pneumococcal types", "Journal of Experimental Medicine", doi("10.1084/jem.79.2.137"), "read"],
  ["watson", "Watson, Crick (1953): Molecular structure of nucleic acids", "Nature", doi("10.1038/171737a0"), "title"],
  ["franklin", "Franklin, Gosling (1953): Molecular configuration in sodium thymonucleate", "Nature", doi("10.1038/171740a0"), "title"],
  ["kcl", "The story behind Photograph 51", "King’s College London", "https://www.kcl.ac.uk/the-story-behind-photograph-51", "excerpt"],
  ["cobb", "Cobb, Comfort (2023): What Rosalind Franklin truly contributed to the discovery of DNA’s structure", "Nature", "https://www.nature.com/articles/d41586-023-01313-5", "excerpt"],
  ["nobel", "The Nobel Prizes of 1962, 1968, 1993, 2020 and 2022", "NobelPrize.org", "https://www.nobelprize.org/", "excerpt"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const HOW = Object.freeze(["read", "title", "excerpt", "memory"]);
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** Which sources each scene rests on. */
export const SCENE_SOURCES = Object.freeze({
  gene: ["code", "openstax", "helix", "burset", "ingolia", "kyte"], mutate: ["code", "hgvs", "clinvar", "ingram", "malaria"],
  copy: ["openstax", "meselson"], mitosis: ["openstax", "tjio"], meiosis: ["openstax", "halldorsson", "mtdna", "anderson", "wei"],
  cross: ["mendel", "eye", "simcoe", "tongue", "openstax"], abo: ["abo"], pedigree: ["openstax"], many: ["yengo", "simcoe"],
  pcr: ["pcr", "openstax"], gel: ["openstax", "jeffreys", "str"], reads: ["sanger", "nurk"], crispr: ["jinek", "casgevy", "law"], compare: ["visscher", "str", "ancestry", "erlich", "gdpr"],
});
/** Only plain https addresses become links. */
export function isSafeUrl(url) {
  try {
    const { protocol, username, password } = new URL(url);
    return protocol === "https:" && !username && !password;
  } catch {
    return false;
  }
}
