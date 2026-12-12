// A short, hand-written list of very common English words (written for this
// site, not taken from any source). It lets the estimator recognise everyday
// words that are missing from the common-password and EFF lists. Every word
// gets the same rank (the list size), a deliberately rough estimate.

export const COMMON_ENGLISH_WORDS = Object.freeze(`
the and that have for not with you this but his from they say her she will one all would there
their what out about who get which when make can like time just him know take people into year
your good some could them see other than then now look only come its over think also back after
use two how our work first well way even new want because any these give day most are was were
been has had did does love life world home house money family friend happy secret little big great
best very really never always again here where why yes nothing everything something someone everyone
open close start stop welcome hello thank thanks please sorry sunshine summer winter spring autumn
red blue green black white yellow purple orange pink silver gold cat dog fish bird horse tiger lion
bear wolf eagle dragon monkey snake apple banana cherry lemon chocolate coffee water fire earth wind
star moon sun sky sea ocean river mountain tree flower rose king queen prince princess boy girl man
woman baby mother father mom dad sister brother school game play music movie book car phone computer
internet password admin user login master super power magic dream angel devil heart hope peace light
dark night morning today tomorrow forever number three four five six seven eight nine ten hundred
thousand million january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday long short high low old young hot cold fast
slow free true false right left bad better last next week month name word city country football soccer
baseball hockey basketball team player win winner lucky cool sweet honey sugar candy pizza cookie
`.trim().split(/\s+/));
