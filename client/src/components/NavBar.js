import React, { useEffect, useState } from 'react';
import { AppBar, Toolbar, Typography, Box, IconButton, Button } from '@mui/material';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';

const navItems = [
  { href: '/', text: 'Home' },
  { href: '/recipe', text: 'Search Recipes' },
  { href: '/mealplan', text: 'One Day Meal Plan' },
  { href: '/occasion', text: 'Recipe Collections' },
  { href: '/surprise', text: 'Surprise Me' },
];

export default function NavBar() {
  const [authUser, setAuthUser] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() =>{
    const token = localStorage.getItem('token');
    const username = localStorage.getItem('username');

    if (token && username) {
      setAuthUser({ token, username });
    } else {
      setAuthUser(null);
    }
  }, [location]);

  /** Logout */
  const handleLogoutClick = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    setAuthUser(null);
    navigate('/');
  };

  /** Go to login page */
  const handleLoginClick = () => {
    navigate('/login');
  };
  return (
    <AppBar
      position="static"
      sx={{
        backgroundColor: '#FF7043',
        boxShadow: '0 4px 6px rgba(0,0,0,0.2)',
      }}
    >
      <Toolbar sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {/* Logo / Brand */}
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <IconButton edge="start" color="inherit" aria-label="logo" sx={{ mr: 1 }}>
            <RestaurantMenuIcon />
          </IconButton>
          <Typography variant="h5" sx={{ fontWeight: 'bold', fontFamily: 'cursive' }}>
            CookQuest
          </Typography>
        </Box>

        {/* Navigation Links */}
        <Box sx={{ display: 'flex', gap: 3 }}>
          {navItems.map((item) => (
            <NavLink
              key={item.href}
              to={item.href}
              style={({ isActive }) => ({
                textDecoration: 'none',
                color: isActive ? '#FFF176' : '#FFFFFF',
                fontWeight: isActive ? 'bold' : '500',
                fontFamily: 'sans-serif',
                transition: 'color 0.2s',
              })}
            >
              {item.text}
            </NavLink>
          ))}
        </Box>
        {/* login / logout + username */}
        {authUser ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" sx={{ color: '#FFE0B2' }}>
                Hi, {authUser.username}
              </Typography>
              <Button
                color="inherit"
                size="small"
                onClick={handleLogoutClick}
                sx={{ border: '1px solid #FFE0B2', borderRadius: 2, textTransform: 'none' }}
              >
                Logout
              </Button>
            </Box>
          ) : (
            <Button
              color="inherit"
              size="small"
              onClick={handleLoginClick}
              sx={{ border: '1px solid #FFE0B2', borderRadius: 2, textTransform: 'none' }}
            >
              Login
            </Button>
          )}
      </Toolbar>
    </AppBar>
  );
}
