import { Container, Button, Typography, Divider, Box } from '@mui/material';
import { NavLink } from 'react-router-dom';
import { useState, useEffect } from 'react';

import food1 from '../assets/food1.jpg';
import food2 from '../assets/food2.jpg';
import food3 from '../assets/food3.jpg';
import food4 from '../assets/food4.jpg';
import food5 from '../assets/food5.jpg';

const images = [food1, food2, food3, food4, food5];

export default function HomePage() {
  const [bgIndex, setBgIndex] = useState(0);

  // change image every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setBgIndex((prev) => (prev + 1) % images.length);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const buttons = [
    { text: "Search Recipes", to: "/recipe" },
    { text: "Surprise Me", to: "/surprise" },
    { text: "One Day Meal Plan", to: "/mealplan" },
    { text: "Recipe Collections", to: "/occasion" },
  ];

  return (
    <Box
      sx={{
        minHeight: '100vh',
        position: 'relative',
        backgroundImage: `url(${images[bgIndex]})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        transition: 'background-image 1s ease-in-out',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        textShadow: '2px 2px 8px rgba(0,0,0,0.7)',
        overflow: 'hidden',
      }}
    >
      {/* Overlay */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          backgroundColor: 'rgba(0,0,0,0.5)', // semi-transparent black
          zIndex: 1,
        }}
      />

      {/* Content */}
      <Box sx={{ position: 'relative', zIndex: 2, textAlign: 'center', px: 2 }}>
        <Typography variant="h2" gutterBottom>
          Welcome to CookQuest!
        </Typography>
        <Typography variant="h6" gutterBottom>
          Discover recipes, get inspired, or let us surprise you with something new!
        </Typography>

        <Divider sx={{ my: 2, width: '50%', borderColor: 'rgba(255,255,255,0.7)', mx: 'auto' }} />

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center', mt: 2 }}>
          {buttons.map((btn, idx) => (
            <Button
              key={idx}
              component={NavLink}
              to={btn.to}
              sx={{
                backgroundColor: '#ff6f61', // unified modern color
                color: '#fff',
                fontWeight: 600,
                borderRadius: 2,
                px: 3,
                py: 1.5,
                textTransform: 'none',
                boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                '&:hover': {
                  backgroundColor: '#ff856f',
                  boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
                },
                transition: 'all 0.3s ease',
              }}
            >
              {btn.text}
            </Button>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
