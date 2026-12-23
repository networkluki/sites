// The sequences that come with the lab. All are invented, except the first letters of the coding
// sequence of human beta-globin (HBB), a short and well-known teaching example.
export const EXAMPLES = Object.freeze({
  // Codes for M-D-N-A-L-I-F-E: three exons and two (very short) introns.
  first: "GGAGCCACCATGGACAACgtaagtctgactttctcagGCACTGATCgtgagtatcaaccttacagTTCGAATAAGCTTGC",
  hbb: "ATGGTGCATCTGACTCCTGAGGAGAAGTCTGCCGTTACTGCCCTGTGGGGCAAGGTGAACGTGGATGAAGTTGGTGGTGAGGCCCTGGGC",
  // No introns, and something to read in more than one frame.
  frames: "CTATGGCATGACCGAATGCTTGGATCCATGTAAGGCTTAGCATCGATGGTTAACCTGA",
  // A row of CAG, for changes that repeat letters.
  repeat: "GCCACCATGGCTCAGCAGCAGCAGCCGAAACTGTGGTAAGCTC",
  // Without a start codon.
  silent: "GGCTTAACCGTACCTTGACCGGTTAACCGTCATTGGC",
});
export const EXAMPLE_IDS = Object.freeze(Object.keys(EXAMPLES));
export const DEFAULT_EXAMPLE = "first";
export const getExample = (id) => (Object.hasOwn(EXAMPLES, id) ? EXAMPLES[id] : null);
