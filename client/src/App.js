import { BrowserRouter, Routes, Route } from "react-router-dom";
import { CssBaseline, ThemeProvider } from '@mui/material';
import { indigo, amber } from '@mui/material/colors';
import { createTheme } from "@mui/material/styles";

import NavBar from './components/NavBar';
import AuthForm from './components/Authform';
import HomePage from './pages/HomePage';
import SearchRecipe from './pages/SearchRecipe';
import RecipeInfo from './pages/RecipeInfo';
import MealPlan from './pages/MealPlan';
import Occasion from './pages/Occasion';
import Surprise from './pages/Surprise';

export const theme = createTheme({
  palette: {
    primary: indigo,
    secondary: amber,
  },
});

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <NavBar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/recipe" element={<SearchRecipe />} />
          <Route path="/recipes/:recipe_id" element={<RecipeInfo />} />
          <Route path="/mealplan" element={<MealPlan />} />
          <Route path="/occasion" element={<Occasion />} />
          <Route path="/surprise" element={<Surprise />} />
          <Route path="/login" element={<AuthForm />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
