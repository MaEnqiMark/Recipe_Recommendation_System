import pandas as pd

# Path to your file
PATH = "recipes_w_search_terms.processed.with_g.csv"

# Load CSV
df = pd.read_csv(PATH)

# Print the first row
for i in range(10):
    print(df.iloc[i])

