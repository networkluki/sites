import sys

import matplotlib
import numpy
import pandas
import scipy
import sklearn

# Check that the tools are installed, and which versions you have.
print("Python      ", sys.version.split()[0])
print("NumPy       ", numpy.__version__)
print("pandas      ", pandas.__version__)
print("Matplotlib  ", matplotlib.__version__)
print("SciPy       ", scipy.__version__)
print("scikit-learn", sklearn.__version__)
