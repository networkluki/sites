from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score

# Scores from a spam filter (0-100) for 8 spam e-mails and 32 ordinary ones.
spam = [61, 75, 62, 60, 49, 38, 86, 74]
other = [48, 34, 37, 33, 2, 45, 39, 38, 1, 1, 15, 22, 35, 29, 39, 19,
         35, 37, 19, 59, 39, 50, 19, 17, 24, 28, 41, 34, 22, 14, 21, 68]
scores = spam + other
actual = [1] * len(spam) + [0] * len(other)

# Call everything with a score of at least 50 spam.
predicted = [1 if score >= 50 else 0 for score in scores]
tn, fp, fn, tp = confusion_matrix(actual, predicted).ravel()
print(f"TP {tp}, FP {fp}, FN {fn}, TN {tn}")
print(f"accuracy  {accuracy_score(actual, predicted):.3f}")
print(f"precision {precision_score(actual, predicted):.3f}")
print(f"recall    {recall_score(actual, predicted):.3f}")
print(f"F1        {f1_score(actual, predicted):.3f}")

# A "filter" that never says spam still gets most e-mails right.
never = [0] * len(scores)
print(f"never spam: accuracy {accuracy_score(actual, never):.3f}, recall {recall_score(actual, never):.3f}")
