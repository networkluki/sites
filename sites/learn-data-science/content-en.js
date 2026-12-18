// The course text in English. content-sv.js has the same keys and the same block structure
// (checked by the unit tests). Blocks: { p } paragraph, { h } subheading, { ul } / { ol } lists,
// { f } formula, { note } callout, { table: { caption, head, rows } }. Text between `backticks` is
// shown as code. Which quiz option is correct is stored in modules.js, not here.

export const CONTENT_EN = {
  intro: {
    title: "What data science is",
    lead: "Data science is the craft of answering questions with data: collecting it, cleaning it, looking at it, modelling it and explaining what you found.",
    explain: [
      { p: "Most projects follow the same loop, whatever the subject. You rarely walk through it once: what you see while exploring usually sends you back to collect or clean more." },
      { h: "The workflow" },
      {
        ol: [
          "Question: decide what you want to know, and what a useful answer would look like.",
          "Collect: find or gather the data: files, databases, surveys, sensors.",
          "Clean: fix types, handle missing values and remove duplicates and obvious errors.",
          "Explore: summarise and draw the data until you understand what is in it.",
          "Model: describe a pattern with statistics or machine learning.",
          "Evaluate: check how well the model works on data it has not seen.",
          "Communicate: explain the result, and how sure you are, to the people who need it.",
        ],
      },
      { h: "Roles" },
      {
        ul: [
          "A data analyst answers questions with existing data: queries, summaries, charts and reports.",
          "A data scientist also builds models: experiments, predictions and statistical inference.",
          "A data engineer builds and maintains the pipelines and databases that make the data available and reliable.",
        ],
      },
      { p: "The titles overlap and differ between workplaces. In a small team one person often does all three." },
      { h: "What to learn, in what order" },
      {
        ol: [
          "Enough programming to load a file and work with a table (Python is a common first choice).",
          "Descriptive statistics and charts, so that you can look at data critically.",
          "Probability and the idea of a sample, so that you know what chance alone can do.",
          "Regression and the basics of machine learning, including how to evaluate a model honestly.",
          "Practice on real, messy data, and practice explaining what you found.",
        ],
      },
      { p: "This course follows that order. Every module has a short explanation, a worked example, something to try, a Python example and a few questions." },
    ],
    example: [
      { p: "A café owner wonders: do we sell more coffee on sunny days? That is the question. She collects one week of sales and writes down the weather. One day's count is missing, so that day is left out (cleaning). The average is 115 cups on rainy days and about 182 on sunny days (exploring)." },
      { p: "Is that an answer? Not yet. Six days is very little data, and Saturdays may differ from weekdays whatever the weather. An honest report says: sunny days sold more this week, and we need more weeks to know whether it holds." },
    ],
    code: [{ title: "The café example in pandas", lead: "pandas is the most used Python library for tables. Here it loads the week, drops the incomplete day and computes the mean per kind of weather." }],
    mistakes: [
      "Starting with the tool or the model instead of the question.",
      "Skipping the exploring step and trusting a number you have never seen drawn.",
      "Reporting a result without saying how much data it rests on.",
      "Treating cleaning as a chore to hurry through: it usually takes most of the time, and mistakes there follow you all the way.",
    ],
    quiz: [
      {
        q: "Which step comes first in a data science project?",
        options: ["Choosing a model", "Deciding on the question", "Drawing a chart", "Cleaning the data"],
        explain: "Everything else depends on the question: which data you need, what counts as clean and how to judge the result.",
      },
      {
        q: "Who mainly builds the pipelines and databases that make data available?",
        options: ["The data engineer", "The data analyst", "The data scientist"],
        explain: "Data engineers build and maintain the pipelines and storage. Analysts and scientists mostly use the data.",
      },
      {
        q: "The café sold more on sunny days during one week. What is a fair conclusion?",
        options: ["Sun causes people to buy coffee", "Weather has no effect", "It is a pattern worth checking with more data"],
        explain: "One week is too little to rule out chance or other explanations, such as the day of the week.",
      },
    ],
  },

  data: {
    title: "Data basics",
    lead: "Almost all data you will meet is, or can be turned into, a table. Knowing what the rows, columns and values mean is the start of every analysis.",
    explain: [
      { p: "In a table, a row is one observation (a person, an order, a day) and a column is one variable (age, price, date). A table of 500 customers with 8 facts about each has 500 rows and 8 columns." },
      { h: "Types of variables" },
      {
        table: {
          caption: "The four types you meet most often",
          head: ["Type", "Examples", "What you can do with it"],
          rows: [
            ["Numeric", "age, price, temperature", "add, average, compare"],
            ["Categorical", "city, product, colour", "count, group"],
            ["Ordinal", "size S/M/L, grade A–F", "count, group, sort (there is an order, but the steps are not equal)"],
            ["Date and time", "date of order, timestamp", "sort, take differences, group by month or weekday"],
          ],
        },
      },
      { p: "The type decides what makes sense. The mean of postcodes is a number, but it means nothing: a postcode is a category written with digits." },
      { h: "Tidy data" },
      { p: "A table is tidy when every variable has its own column, every observation its own row and every value its own cell. Tools such as pandas and SQL are built for that shape, so a first step is often to reshape a table into it." },
      { h: "Missing values and outliers" },
      { p: "A missing value is a cell without a value: the question was not answered or the sensor was off. First find out why it is missing. Then you can leave those rows out, fill in a value (and say that you did), or keep them and use methods that cope with gaps. Never let a missing value silently become 0." },
      { p: "An outlier is a value far from the rest. It can be an error (an age of 440) or real and important (one very large order). Look at it before you decide; do not delete values only because they are inconvenient." },
    ],
    example: [
      { p: "This table is easy to read but not tidy: the years are column names, although year is a variable." },
      { table: { caption: "Wide: one column per year", head: ["City", "2023", "2024"], rows: [["Lund", "120", "135"], ["Visby", "80", "–"]] } },
      { p: "The tidy version has one row per city and year. The missing value for Visby in 2024 is now one clearly empty cell." },
      { table: { caption: "Tidy: one row per observation", head: ["City", "Year", "Sales"], rows: [["Lund", "2023", "120"], ["Lund", "2024", "135"], ["Visby", "2023", "80"], ["Visby", "2024", "(missing)"]] } },
    ],
    code: [{ title: "Types and missing values in pandas", lead: "pandas guesses the type of every column. Dates and ordered categories you have to declare yourself." }],
    mistakes: [
      "Averaging numbers that are really categories: postcodes, ID numbers, survey answers coded 1–5 without thought.",
      "Letting missing values become 0, or dropping rows without counting how many disappeared.",
      "Deleting outliers without looking at them.",
      "Storing dates as text, so that they sort alphabetically instead of in time order.",
    ],
    quiz: [
      {
        q: "What type of variable is a T-shirt size (S, M, L)?",
        options: ["Numeric", "Categorical without order", "Ordinal", "Date"],
        explain: "The sizes have an order, but the steps between them are not numbers you can calculate with.",
      },
      {
        q: "In a tidy table, what does one row hold?",
        options: ["One variable", "One observation", "One data type"],
        explain: "Tidy data: every variable is a column, every observation is a row and every value is a cell.",
      },
      {
        q: "A column of ages contains the value 440. What should you do first?",
        options: ["Delete the row", "Replace it with the mean", "Find out whether it is an error", "Nothing; all values are equally valid"],
        explain: "An outlier can be an error or a real value. Look at it, and at where it came from, before you decide.",
      },
    ],
  },

  stats: {
    title: "Descriptive statistics",
    lead: "A few numbers can describe thousands of values: where the middle is and how spread out they are. Each measure hides something, so know what each one does.",
    explain: [
      { h: "The middle" },
      {
        ul: [
          "The mean is the sum of the values divided by how many there are. Every value pulls on it, so one extreme value moves it.",
          "The median is the middle value when the values are sorted (with an even number of values: the mean of the two in the middle). Extreme values hardly affect it.",
          "The mode is the most frequent value. There can be several modes or none worth naming.",
        ],
      },
      { h: "The spread" },
      {
        ul: [
          "The range is the largest value minus the smallest.",
          "The variance is the average squared distance from the mean, and the standard deviation is its square root, in the same unit as the data.",
          "The quartiles Q1, Q2 (the median) and Q3 split the sorted values into four parts with equally many values. The interquartile range IQR = Q3 − Q1 covers the middle half.",
        ],
      },
      { h: "Two definitions of variance" },
      { f: "population: σ² = Σ(xᵢ − x̄)² / n        sample: s² = Σ(xᵢ − x̄)² / (n − 1)" },
      { p: "Divide by n when your values are the whole population you care about. Divide by n − 1 when they are a sample used to estimate the spread of something larger: a sample tends to lie closer to its own mean than to the true mean, and n − 1 corrects for that. Tools differ: NumPy's `std` divides by n unless you pass `ddof=1`, while pandas and most calculators' s divide by n − 1. This page shows both." },
      { h: "Which quartiles?" },
      { p: "There are several accepted ways to compute quartiles, and they can give slightly different answers for small data sets. This page uses linear interpolation between the two nearest values, at position (n − 1)·p counted from 0 in the sorted list. It is the default in NumPy, pandas, R and Excel's QUARTILE.INC. Box plots here draw whiskers to the most extreme values within 1.5 × IQR of the box; values beyond that are drawn as separate points." },
    ],
    example: [
      { p: "Take the five values 2, 4, 4, 5 and 10." },
      {
        ul: [
          "Mean: (2 + 4 + 4 + 5 + 10) / 5 = 25 / 5 = 5.",
          "Median: the middle of 2, 4, 4, 5, 10 is 4. Mode: 4 (it occurs twice). Range: 10 − 2 = 8.",
          "Squared distances from the mean: 9, 1, 1, 0 and 25, which add up to 36.",
          "Population variance: 36 / 5 = 7.2, standard deviation √7.2 ≈ 2.68.",
          "Sample variance: 36 / 4 = 9, standard deviation √9 = 3.",
          "Quartiles: Q1 is at position (5 − 1) × 0.25 = 1, which is the value 4; Q3 is at position 3, which is the value 5. IQR = 5 − 4 = 1.",
        ],
      },
      { p: "The value 10 pulls the mean up to 5, above four of the five values. The median stays at 4." },
    ],
    code: [{ title: "The same measures in Python", lead: "The pay data from the demo. Note `ddof=1` for the sample standard deviation." }],
    mistakes: [
      "Reporting only the mean for skewed data such as pay or house prices; give the median too.",
      "Mixing up the two standard deviations, or not saying which one you used.",
      "Comparing quartiles from two tools without checking that they use the same method.",
      "Reading a standard deviation without looking at the shape: two very different data sets can have the same mean and spread.",
    ],
    quiz: [
      {
        q: "Nine people earn about 30 000 and one earns 500 000. Which measure best describes a typical person's pay?",
        options: ["The mean", "The median", "The range"],
        explain: "The one very high value pulls the mean far up. The median stays with the nine.",
      },
      {
        q: "You measured 20 of a factory's 10 000 screws and want to estimate the spread of all of them. What do you divide by in the variance?",
        options: ["n = 20", "n − 1 = 19", "10 000"],
        explain: "The 20 are a sample used to estimate the spread of a larger population, so divide by n − 1.",
      },
      {
        q: "What does the interquartile range (IQR) cover?",
        options: ["All values", "The middle half of the values", "The values within one standard deviation", "The largest quarter of the values"],
        explain: "IQR = Q3 − Q1: a quarter of the values lie below Q1 and a quarter above Q3, so half lie in between.",
      },
    ],
  },

  charts: {
    title: "Visualisation",
    lead: "A chart lets you see patterns that a table hides, and lets a reader take them in at a glance. Choose the chart from the question, and draw it so that it cannot be misread.",
    explain: [
      { h: "Which chart for which question?" },
      {
        table: {
          caption: "Five charts that cover most needs",
          head: ["Question", "Chart", "Shows"],
          rows: [
            ["How do the groups compare?", "Bar chart", "one number per category, as the length of a bar"],
            ["How does it change over time?", "Line chart", "a value over an ordered axis, usually time"],
            ["How are the values distributed?", "Histogram", "how many values fall in each interval"],
            ["Do two variables go together?", "Scatter plot", "one point per observation, x against y"],
            ["How do several distributions compare?", "Box plot", "median, quartiles and outliers per group"],
          ],
        },
      },
      { h: "Charts that mislead" },
      {
        ul: [
          "A truncated axis: a bar chart whose value axis does not start at zero. Bars are compared by length, so cutting them makes small differences look large. (For line charts and scatter plots a zoomed axis is often fine, because position is read, not length. Label it clearly.)",
          "Two different y axes in one chart: by choosing the two scales you can make any two lines appear to follow each other or cross wherever you like.",
          "Pie charts with many slices: angles and areas are hard to compare. With more than a few categories, use a bar chart.",
          "Decoration that distorts: 3D effects, pictures scaled in both height and width, unlabelled axes.",
        ],
      },
      { p: "Every chart needs a title or caption that says what is shown, labelled axes with units, and the source of the data." },
    ],
    example: [
      { p: "Four products have 82, 84, 85 and 87 per cent satisfied customers. Product D is 5 percentage points ahead of A: 87 / 82 ≈ 1.06, about 6 per cent more." },
      { p: "Draw the bars from 80 instead of 0, and bar A is 2 units long while bar D is 7: D now looks three and a half times as large as A. The numbers are the same; only the picture has changed. Try it below." },
    ],
    code: [{ title: "A bar chart with Matplotlib", lead: "Matplotlib is the basic charting library in Python. `set_ylim(0, 100)` makes the scale explicit." }],
    mistakes: [
      "Cutting the value axis of a bar chart.",
      "Choosing a chart because it looks impressive rather than because it answers the question.",
      "Leaving out axis labels, units or the number of observations.",
      "Relying on colour alone to tell series apart: some readers cannot see the difference, and a black-and-white print removes it.",
    ],
    quiz: [
      {
        q: "You want to show how the temperature changed hour by hour during a day. Which chart fits best?",
        options: ["Pie chart", "Line chart", "Box plot"],
        explain: "A line chart shows a value over an ordered axis such as time.",
      },
      {
        q: "Why is a bar chart with an axis starting at 80 misleading?",
        options: ["Bars are compared by length, and the lengths no longer match the values", "Bar charts may only show whole numbers", "Axes must always end at 100"],
        explain: "The eye compares bar lengths. Cut the axis and the lengths are no longer proportional to the values.",
      },
      {
        q: "Which chart shows whether two numeric variables go together?",
        options: ["Histogram", "Bar chart", "Scatter plot", "Pie chart"],
        explain: "A scatter plot has one point per observation, with one variable on each axis.",
      },
    ],
  },

  probability: {
    title: "Probability and distributions",
    lead: "Data is almost always a sample of something larger, and samples vary by chance. Probability is the tool for saying how much.",
    explain: [
      { p: "A probability is a number between 0 (cannot happen) and 1 (certain). If all outcomes are equally likely, the probability of an event is the number of outcomes in the event divided by the number of possible outcomes. The probability that something does not happen is 1 minus the probability that it does. For independent events, such as two throws of a die, the probability that both happen is the product of the two." },
      { h: "Distributions" },
      { p: "A distribution says which values a variable can take and how likely they are. A histogram of your data shows its observed distribution." },
      { h: "The normal distribution" },
      { p: "The normal distribution is the symmetric bell curve. It is fully described by its mean μ (the centre) and standard deviation σ (the width). Many measurements that are sums of small independent effects are roughly normal; many others, such as incomes and waiting times, are clearly not. Check before you assume it." },
      { h: "The 68–95–99.7 rule" },
      {
        ul: [
          "About 68 % of a normal distribution lies within 1 standard deviation of the mean (68.27 %).",
          "About 95 % lies within 2 standard deviations (95.45 %).",
          "About 99.7 % lies within 3 standard deviations (99.73 %).",
        ],
      },
      { h: "Sampling and the central limit theorem" },
      { p: "A sample is the part of a population you actually measure. Draw another sample and its mean will differ a little: the sample mean has a distribution of its own. The central limit theorem says that for independent values from a distribution with finite variance, the distribution of the sample mean approaches a normal distribution as the sample size n grows, whatever the shape of the original distribution. Its standard deviation, called the standard error, is σ / √n: four times as many values give half the uncertainty." },
    ],
    example: [
      { p: "Two dice: there are 6 × 6 = 36 equally likely outcomes. Six of them give the sum 7 (1+6, 2+5, 3+4, 4+3, 5+2, 6+1), so the probability of a 7 is 6 / 36 = 1/6 ≈ 0.17." },
      { p: "Suppose the heights in a group are roughly normal with mean 170 cm and standard deviation 7 cm (made-up round numbers). Then about 68 % are between 163 and 177 cm, about 95 % between 156 and 184 cm, and about 99.7 % between 149 and 191 cm." },
      { p: "If you measure 49 people from that group, the standard error of their mean height is 7 / √49 = 1 cm: the sample mean will usually land within 2 cm of 170." },
    ],
    code: [{ title: "The rule and the theorem in NumPy and SciPy", lead: "A seed makes the random numbers repeatable. The standard deviation of the sample means matches σ / √n." }],
    mistakes: [
      "Assuming data is normal without looking at a histogram.",
      "Believing that the central limit theorem makes the data normal. It is about the mean of samples, not the individual values.",
      "Mixing up the standard deviation (the spread of values) and the standard error (the uncertainty of a mean).",
      "Expecting a small sample to look like the population, or reading a streak in random data as a pattern.",
    ],
    quiz: [
      {
        q: "A variable is normal with mean 100 and standard deviation 15. Roughly what share of values lies between 70 and 130?",
        options: ["68 %", "95 %", "99.7 %"],
        explain: "70 and 130 are two standard deviations (2 × 15) from the mean, and about 95 % lies within two.",
      },
      {
        q: "What happens to the standard error of the mean when the sample becomes four times as large?",
        options: ["It is unchanged", "It becomes half as large", "It becomes a quarter as large"],
        explain: "The standard error is σ / √n, and √4 = 2, so it is halved.",
      },
      {
        q: "What does the central limit theorem describe?",
        options: ["That all data is normally distributed", "That large samples have no outliers", "The distribution of sample means as the sample grows"],
        explain: "It says that sample means become approximately normal as n grows. The individual values keep their own distribution.",
      },
      {
        q: "What is the probability of two sixes in two throws of a fair die?",
        options: ["1/36", "1/12", "1/6", "2/6"],
        explain: "The throws are independent: 1/6 × 1/6 = 1/36.",
      },
    ],
  },

  regression: {
    title: "Correlation and regression",
    lead: "Do two variables go together, and by how much? Correlation gives the strength of a straight-line relationship as one number; regression gives the line.",
    explain: [
      { h: "Correlation" },
      { p: "Pearson's correlation coefficient r lies between −1 and 1. Near 1, the points lie close to a rising straight line; near −1, a falling one; near 0, there is no straight-line relationship. r measures only linear relationships: a perfect curve can have r close to 0." },
      { h: "Correlation is not causation" },
      { p: "Two variables can go together without one causing the other. A third variable can drive both (ice cream sales and drownings both rise in warm weather), the cause can run the other way, or it can be chance. Showing cause needs more than a correlation: ideally an experiment where you change one thing yourself." },
      { h: "The least-squares line" },
      { p: "A regression line y = a + b·x predicts y from x. The residual of a point is its actual y minus the predicted y: the vertical distance to the line. The least-squares line is the one that makes the sum of the squared residuals as small as possible." },
      { f: "b = Σ(xᵢ − x̄)(yᵢ − ȳ) / Σ(xᵢ − x̄)²        a = ȳ − b·x̄" },
      { h: "R²" },
      { f: "R² = 1 − Σ(residual²) / Σ(yᵢ − ȳ)²" },
      { p: "R² is the share of the variation in y that the line accounts for: 1 means every point is on the line, 0 means the line is no better than always guessing the mean of y. For a straight line with one x, R² equals r²." },
      { h: "Always draw the data" },
      { p: "Anscombe's quartet (1973) is four small data sets with almost the same means, variances, correlation (r ≈ 0.816) and regression line (y ≈ 3.00 + 0.500x), and completely different shapes: a noisy line, a curve, a line with one outlier, and a vertical stack with one far-away point. The numbers alone cannot tell them apart. The demo below has all four." },
    ],
    example: [
      { p: "Four points: (1, 2), (2, 3), (3, 5) and (4, 6). The means are x̄ = 2.5 and ȳ = 4." },
      {
        ul: [
          "Σ(x − x̄)(y − ȳ) = 3 + 0.5 + 0.5 + 3 = 7 and Σ(x − x̄)² = 2.25 + 0.25 + 0.25 + 2.25 = 5.",
          "Slope: b = 7 / 5 = 1.4. Intercept: a = 4 − 1.4 × 2.5 = 0.5. The line is y = 0.5 + 1.4x.",
          "Predictions: 1.9, 3.3, 4.7 and 6.1. Residuals: 0.1, −0.3, 0.3 and −0.1; their squares add up to 0.2.",
          "Σ(y − ȳ)² = 4 + 1 + 1 + 4 = 10, so R² = 1 − 0.2 / 10 = 0.98 and r = √0.98 ≈ 0.99.",
        ],
      },
    ],
    code: [{ title: "Correlation and a line with NumPy", lead: "The first of Anscombe's four data sets." }],
    mistakes: [
      "Reading a correlation as proof of cause.",
      "Computing r without drawing the scatter plot: curves, clusters and single outliers all hide behind the number.",
      "Predicting far outside the range of the data (extrapolation).",
      "Thinking a high R² means that the model is right, or a low one that it is useless.",
    ],
    quiz: [
      {
        q: "Ice cream sales and drownings rise and fall together. What is the most reasonable explanation?",
        options: ["Ice cream causes drownings", "A third factor, warm weather, affects both", "Drownings make people buy ice cream"],
        explain: "Warm weather increases both. A correlation alone does not show that one causes the other.",
      },
      {
        q: "What does r = −0.9 mean?",
        options: ["Almost no relationship", "A strong relationship where y falls as x rises", "An error: r cannot be negative"],
        explain: "The sign gives the direction and the size the strength. −0.9 is a strong falling straight-line relationship.",
      },
      {
        q: "What is a residual?",
        options: ["The slope of the line", "The actual y minus the predicted y", "The mean of the x values", "The distance between two points"],
        explain: "The residual is what the line gets wrong for a point: actual minus predicted.",
      },
      {
        q: "What does Anscombe's quartet show?",
        options: ["That the same summary statistics can come from very different data", "That r is always 0.816", "That regression only works for eleven points"],
        explain: "The four data sets share their means, variances, r and line, and look nothing alike. Draw your data.",
      },
    ],
  },

  ml: {
    title: "Machine learning basics",
    lead: "In machine learning, a program finds a pattern in examples instead of being given the rule. The hard part is not fitting the examples you have, but working on the ones you have not seen.",
    explain: [
      { h: "Supervised and unsupervised learning" },
      {
        ul: [
          "Supervised learning: every example has an answer, the label. The model learns to predict the label from the other columns, the features. Predicting a number (a price) is called regression; predicting a category (spam or not) is called classification.",
          "Unsupervised learning: there are no labels. The model looks for structure, for example groups of similar rows (clustering).",
        ],
      },
      { h: "Training data and test data" },
      { p: "A model can always be made to fit the data it was built on. What you want to know is how it does on new data. So you split the data before you start: the training set is used to fit the model, and the test set is put aside and used only once, at the end, to measure the error. A common split is 80 % for training and 20 % for testing." },
      { h: "Overfitting and underfitting" },
      {
        ul: [
          "An underfitted model is too simple to capture the pattern: the error is high on both training and test data.",
          "An overfitted model is so flexible that it has learned the noise in the training data: the training error is very low, and the test error is high.",
        ],
      },
      { p: "As a model gets more flexible, its training error keeps falling. The test error falls at first and then rises again. The best model is the one with the lowest error on data it has not seen, not the one with the lowest training error." },
      { note: "If you try many models and pick the one with the best test result, the test set has quietly become part of the training. That is why a third part, a validation set, or cross-validation is used for choosing between models." },
    ],
    example: [
      { p: "Forty noisy points lie around a sine curve. Half are used for training and half for testing, and three polynomial models are fitted (the Python example below prints these numbers)." },
      {
        table: {
          caption: "Mean squared error for three models",
          head: ["Model", "Training error", "Test error", "Verdict"],
          rows: [
            ["Degree 1 (a straight line)", "0.23", "0.36", "underfitted: a line cannot follow a wave"],
            ["Degree 3", "0.07", "0.14", "about right"],
            ["Degree 9", "0.02", "3.28", "overfitted: best on the training data, worst on new data"],
          ],
        },
      },
    ],
    code: [{ title: "Train, test and three models with scikit-learn", lead: "scikit-learn is the standard Python library for classical machine learning. Every model has `fit` and `predict`." }],
    mistakes: [
      "Measuring the error on the training data and calling it the model's accuracy.",
      "Letting information from the test set leak into training, for example by scaling or selecting features with all the data before splitting.",
      "Choosing the most complex model because it fits the training data best.",
      "Splitting data at random when rows belong together (the same patient, later points in time): the test is then easier than reality.",
    ],
    quiz: [
      {
        q: "What is a label in supervised learning?",
        options: ["The answer the model should learn to predict", "The name of a column", "A group found by clustering"],
        explain: "The features are the inputs; the label is the known answer for each example.",
      },
      {
        q: "A model has a very low training error and a high test error. What is this called?",
        options: ["Underfitting", "Overfitting", "Clustering"],
        explain: "It has learned the training data, including its noise, and does not generalise.",
      },
      {
        q: "Why is a test set put aside?",
        options: ["To make training faster", "To estimate how the model works on data it has not seen", "To have more data for fitting"],
        explain: "Only data the model has never used can tell you how it will do on new cases.",
      },
    ],
  },

  classification: {
    title: "Classification and evaluation",
    lead: "A classifier puts each case in a category: spam or not, ill or healthy. How good it is depends on which mistakes it makes, not only on how many.",
    explain: [
      { h: "One simple classifier: k nearest neighbours" },
      { p: "To classify a new case, k-nearest neighbours (k-NN) finds the k most similar cases in the training data and takes a vote: the most common class among those neighbours wins. A small k follows the training data closely and can overfit; a large k gives smoother, coarser decisions. Because it is built on distances, the features must be on comparable scales." },
      { h: "The confusion matrix" },
      { p: "With two classes, call the one you are looking for positive. Every case then lands in one of four boxes:" },
      {
        ul: [
          "True positive (TP): positive, and the model said positive.",
          "False positive (FP): negative, but the model said positive. A false alarm.",
          "False negative (FN): positive, but the model said negative. A miss.",
          "True negative (TN): negative, and the model said negative.",
        ],
      },
      { h: "Four measures" },
      { f: "accuracy = (TP + TN) / all        precision = TP / (TP + FP)" },
      { f: "recall = TP / (TP + FN)        F1 = 2 · precision · recall / (precision + recall)" },
      {
        ul: [
          "Accuracy: the share of all cases that were classified correctly.",
          "Precision: of the cases the model called positive, the share that really were.",
          "Recall: of the cases that really were positive, the share the model found.",
          "F1: the harmonic mean of precision and recall. It is high only when both are.",
        ],
      },
      { h: "Why accuracy misleads on imbalanced data" },
      { p: "If only 1 case in 100 is positive, a model that always answers negative is 99 % accurate and finds nothing. With imbalanced classes, look at precision and recall, and at the confusion matrix itself." },
      { h: "The threshold" },
      { p: "Many models give a score, and you choose the threshold above which a case is called positive. A lower threshold finds more of the positives (higher recall) and raises more false alarms (lower precision). Which trade-off is right depends on what each kind of mistake costs." },
    ],
    example: [
      { p: "A spam filter is tested on 40 e-mails, 8 of which are spam. With the threshold at 50 it gives TP = 6, FP = 3, FN = 2 and TN = 29." },
      {
        ul: [
          "Accuracy: (6 + 29) / 40 = 0.875.",
          "Precision: 6 / (6 + 3) = 0.667. A third of the e-mails it stops are not spam.",
          "Recall: 6 / (6 + 2) = 0.75. A quarter of the spam gets through.",
          "F1: 2 × 0.667 × 0.75 / (0.667 + 0.75) = 0.706.",
        ],
      },
      { p: "A filter that never stops anything would be right about the 32 ordinary e-mails: accuracy 32 / 40 = 0.80, recall 0. The accuracy looks decent; the filter is useless." },
    ],
    code: [{ title: "The same numbers with scikit-learn", lead: "The same 40 e-mails as in the demo, with the threshold at 50." }],
    mistakes: [
      "Reporting only accuracy when the classes are imbalanced.",
      "Mixing up precision and recall. Precision looks at what the model flagged; recall looks at what was really there.",
      "Treating the default threshold of 0.5 as given, instead of choosing it from the costs of the two kinds of error.",
      "Using k-NN with features on very different scales, so that one feature decides every distance.",
    ],
    quiz: [
      {
        q: "A test for a disease misses a person who is ill. What is that called?",
        options: ["A false positive", "A false negative", "A true negative"],
        explain: "The person is positive (ill), and the test said negative: a false negative.",
      },
      {
        q: "1 % of transactions are fraud. A model that never flags anything has what accuracy?",
        options: ["1 %", "50 %", "99 %"],
        explain: "It is right about the 99 % that are not fraud, and finds none of the fraud. That is why accuracy alone misleads here.",
      },
      {
        q: "You lower the threshold, so that more cases are called positive. What usually happens?",
        options: ["Recall goes up and precision goes down", "Both go up", "Recall goes down and precision goes up"],
        explain: "More of the real positives are caught, at the price of more false alarms.",
      },
      {
        q: "TP = 8, FP = 2, FN = 8. What is the precision?",
        options: ["0.5", "0.8", "0.2", "1.0"],
        explain: "Precision = TP / (TP + FP) = 8 / 10 = 0.8. (The recall is 8 / 16 = 0.5.)",
      },
    ],
  },

  clustering: {
    title: "Clustering",
    lead: "Clustering looks for groups in data without labels: customers who behave alike, documents on the same subject. k-means is the classic method, and simple enough to follow by hand.",
    explain: [
      { h: "k-means, step by step" },
      {
        ol: [
          "Choose the number of clusters, k, and place k centroids, for example on k randomly chosen points.",
          "Assign: give every point to its nearest centroid.",
          "Update: move every centroid to the mean of the points assigned to it.",
          "Repeat the two steps until no point changes cluster.",
        ],
      },
      { p: "Each step can only lower (or keep) the sum of the squared distances from the points to their centroids, so the method always stops. But it stops at a solution that depends on where the centroids started, and it need not be the best one. In practice it is run several times from different starts, and the run with the smallest sum is kept." },
      { h: "Choosing k" },
      { p: "k-means does not tell you how many clusters there are. More clusters always give a smaller sum of squared distances, down to zero when every point is its own cluster. A common aid is to plot the sum for several k and look for the point where the improvement levels off (the elbow), and above all to ask whether the clusters mean something for the question." },
      { h: "Limits" },
      {
        ul: [
          "It uses distances, so features must be on comparable scales; standardise them first.",
          "It finds round, similar-sized groups best, and gives a grouping even when there are no real groups.",
          "A cluster is a description of the data, not a discovered truth. Check it against what you know.",
        ],
      },
    ],
    example: [
      { p: "Six values on a line: 1, 2, 3, 10, 11 and 12, with k = 2 and the centroids starting badly, at 1 and 2." },
      {
        ol: [
          "Assign: only 1 is nearest the centroid at 1; the other five are nearest the centroid at 2.",
          "Update: the centroids move to 1 and (2 + 3 + 10 + 11 + 12) / 5 = 7.6.",
          "Assign: now 1, 2 and 3 are nearest the first centroid, and 10, 11 and 12 the second.",
          "Update: the centroids move to 2 and 11.",
          "Assign: nothing changes, so the algorithm has converged.",
        ],
      },
    ],
    code: [{ title: "k-means with scikit-learn", lead: "`n_init=10` runs the algorithm from ten different starts and keeps the best. The cluster numbers themselves carry no meaning." }],
    mistakes: [
      "Treating the clusters as real categories without checking that they mean anything.",
      "Forgetting to scale the features, so that the one with the largest numbers decides everything.",
      "Running k-means once and trusting the result; another start can give another answer.",
      "Choosing k only because it gives the smallest sum of squared distances. A larger k always does.",
    ],
    quiz: [
      {
        q: "What happens in the update step of k-means?",
        options: ["Every point is given to its nearest centroid", "Every centroid is moved to the mean of its points", "A new cluster is added"],
        explain: "Assign gives points to centroids; update moves each centroid to the mean of its points.",
      },
      {
        q: "Why is k-means usually run several times?",
        options: ["The result depends on where the centroids start", "It becomes more exact with every run", "To find the labels"],
        explain: "Different starts can end in different solutions. The run with the smallest sum of squared distances is kept.",
      },
      {
        q: "Is clustering supervised or unsupervised learning?",
        options: ["Supervised: it needs labels", "Unsupervised: there are no labels"],
        explain: "Clustering looks for groups in data that has no answers attached.",
      },
    ],
  },

  practice: {
    title: "Working with data in practice",
    lead: "Real projects are mostly about getting data into shape, asking it simple questions, and making sure someone else can repeat what you did.",
    explain: [
      { h: "A cleaning checklist" },
      {
        ol: [
          "Look first: the number of rows and columns, the first rows, the type of every column.",
          "Fix the types: numbers stored as text, dates, categories.",
          "Count the missing values per column and decide, column by column, what to do with them.",
          "Look for duplicates and for values that cannot be right (negative ages, dates in the future).",
          "Make categories consistent: \"Lund\", \"lund\" and \"Lund \" are three different values to a computer.",
          "Write down every decision, and keep the raw data untouched.",
        ],
      },
      { h: "pandas and SQL" },
      { p: "Two tools do most of the everyday work. pandas handles tables in Python: read, filter, group, summarise, plot. SQL is the language of relational databases, where much data lives: you describe the rows you want, and the database works out how to fetch them. The two examples below ask the same questions of the same orders, so you can compare them line by line." },
      { h: "Reproducibility" },
      {
        ul: [
          "Do the work in code (a script or a notebook), not by hand in a spreadsheet, so that every step can be run again.",
          "Set a seed wherever random numbers are used.",
          "Record the versions of the libraries you used.",
          "Keep the raw data read-only and under a clear name; save cleaned data separately.",
          "Use version control such as Git for the code.",
        ],
      },
      { h: "Ethics and privacy" },
      { p: "Data about people is data about someone. A model learns from the past, including its injustices: if earlier decisions were biased, a model trained on them repeats the bias, and it can perform worse for groups that are poorly represented in the data. Check results per group, and ask who could be harmed if the model is wrong." },
      { p: "In the EU, the General Data Protection Regulation (GDPR, Regulation (EU) 2016/679, in application since 25 May 2018) sets rules for handling personal data: any information relating to an identified or identifiable living person. Among its principles are that personal data must be processed lawfully, fairly and transparently, be collected for specified purposes, be limited to what is necessary, and be kept secure. Removing names does not necessarily make data anonymous if people can still be singled out. This is an overview and not legal advice: for a real project, ask the organisation's data protection officer or the data protection authority (in Sweden, IMY)." },
    ],
    example: [
      { p: "A file of seven orders has the columns order_id, city, product, quantity and unit_price. One order has no quantity." },
      {
        ol: [
          "Inspect: 7 rows, 5 columns; 1 missing value in quantity.",
          "Clean: leave out the order without a quantity, and say so. Six orders remain.",
          "Add a column: total = quantity × unit price.",
          "Filter: the orders with a total above 200 are number 3 (267) and number 6 (240).",
          "Group and aggregate: Lund has 3 orders worth 597, Visby 2 worth 223, Umeå 1 worth 89.",
        ],
      },
    ],
    code: [
      { title: "A typical pandas session", lead: "Read, inspect, clean, filter, group, aggregate and plot. Normally the data comes from a file with `pd.read_csv(\"orders.csv\")`." },
      { title: "The same questions in SQL", lead: "Run with SQLite. `WHERE` filters rows, `GROUP BY` forms groups and `COUNT` and `SUM` summarise each group. The output shows the result of the two SELECT statements." },
    ],
    mistakes: [
      "Editing the raw file by hand, so that nobody can tell what was changed.",
      "Dropping rows with missing values without counting them or asking why they are missing.",
      "Forgetting that SQL's NULL is not equal to anything, not even NULL: use `IS NULL`, not `= NULL`.",
      "Sharing or publishing data about people without checking that you are allowed to.",
    ],
    quiz: [
      {
        q: "Which SQL keyword filters rows before they are grouped?",
        options: ["WHERE", "GROUP BY", "ORDER BY"],
        explain: "WHERE keeps the rows that match a condition; GROUP BY then forms groups, and ORDER BY sorts the result.",
      },
      {
        q: "What makes an analysis reproducible?",
        options: ["That it was done quickly", "That the steps are in code, with seeds and versions recorded", "That the result was saved as a picture"],
        explain: "Someone else, or you in six months, should be able to run the same steps and get the same result.",
      },
      {
        q: "A data set has had the names removed, but contains postcode, date of birth and occupation. Is it certainly anonymous?",
        options: ["Yes, without names nobody can be identified", "No, a combination of details can single out a person"],
        explain: "People can often be identified from a combination of facts. Data that can be linked to a person is still personal data.",
      },
    ],
  },

  next: {
    title: "Where to go next",
    lead: "You have seen the whole path once. The next step is to walk it yourself, slowly, with real data. Tick off the list as you go; it is saved in this browser.",
    explain: [
      { p: "Learn a little of each thing and then use it, rather than finishing one subject before starting the next. A small project that you complete teaches more than a large one you abandon." },
    ],
    example: [
      { p: "A good first project has one clear question and a data set small enough to look through: for example, \"Which weekday has the most bicycle traffic in my town, and has it changed over the years?\" Collect the data from an open source, clean it, draw two or three charts, answer the question in a few sentences and say what the data cannot tell you." },
    ],
    roadmapTitle: "A learning roadmap",
    roadmap: {
      math: { title: "Mathematics", text: "Percentages, logarithms, reading formulas with Σ, the equation of a line. Later: a little linear algebra and calculus." },
      python: { title: "Python", text: "Variables, lists, dictionaries, loops, functions, reading files. Work in notebooks." },
      pandas: { title: "pandas and NumPy", text: "Load a table, select and filter, group and aggregate, join two tables, handle missing values." },
      sql: { title: "SQL", text: "SELECT, WHERE, GROUP BY, ORDER BY and JOIN are enough for most everyday questions." },
      viz: { title: "Visualisation", text: "Bar, line, histogram, scatter and box plot; labels and honest axes." },
      stats: { title: "Statistics", text: "Descriptive measures, distributions, sampling, confidence intervals and hypothesis tests." },
      ml: { title: "Machine learning", text: "Train and test, regression, classification, evaluation, overfitting, cross-validation." },
      project: { title: "A portfolio project", text: "One question, real data, a short readable report with code that others can run." },
    },
    projectsTitle: "Project ideas",
    projects: [
      "Weather: how have temperatures in your town changed over 50 years? (Open data from a national weather service.)",
      "Your own data: steps, sleep, spending or reading for a few months. What patterns are there?",
      "A public survey or official statistics: compare regions or years, and practise honest charts.",
      "A classic practice data set with a known answer, to try a first model and evaluate it properly.",
    ],
    linksTitle: "Official documentation",
    linksLead: "These sites are the reference for the tools named in this course. The links open in this tab.",
    links: {
      python: "The Python tutorial",
      pandas: "pandas: getting started",
      numpy: "NumPy: the absolute basics for beginners",
      sklearn: "scikit-learn: getting started",
      matplotlib: "Matplotlib: tutorials",
      jupyter: "Project Jupyter",
      kaggle: "Kaggle Learn: short free courses",
    },
    code: [{ title: "Check your installation", lead: "The output shows the versions used when the examples on this page were run; yours will differ." }],
    mistakes: [
      "Collecting courses instead of finishing projects.",
      "Waiting until you \"know enough maths\" before touching data. Learn both side by side.",
      "Copying code that works without understanding what it does.",
      "Skipping the write-up. Explaining a result is half the job.",
    ],
    quiz: [
      {
        q: "What is a good first project?",
        options: ["A large system with many models", "One clear question and a small, real data set", "Reading three more textbooks"],
        explain: "A small project you finish, with a question, data, charts and a short conclusion, teaches the whole workflow.",
      },
      {
        q: "Which SQL keywords are enough for most everyday questions?",
        options: ["SELECT, WHERE, GROUP BY, ORDER BY and JOIN", "Only CREATE TABLE", "You need all of SQL first"],
        explain: "Selecting, filtering, grouping, sorting and joining cover most everyday analysis.",
      },
    ],
  },
};
