//use jest and supertest to test the routes
const mockPgQuery = jest.fn();

jest.mock('pg', () => {
  const types = { setTypeParser: jest.fn() };

  class Pool {
    query(sql, params) {
      return mockPgQuery(sql, params);
    }
    connect() {
    }
  }

  return { Pool, types };
});

//  mock ../db
jest.mock('../db', () => ({
  query: jest.fn(),
}));

const db = require('../db');
jest.mock('bcryptjs', () => ({
    hash: jest.fn(),
    compare: jest.fn(),
  }));
  
  jest.mock('jsonwebtoken', () => ({
    sign: jest.fn(() => 'fake-jwt-token'),
  }));
  
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const routes = require('../routes');

beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterAll(() => {
  console.error.mockRestore();
  console.log.mockRestore();
});

beforeEach(() => {
  jest.clearAllMocks();
});

// mock req & res
function mockReqRes(query = {}, params = {}, body = {}) {
  const req = { query, params, body };
  const res = {
    json: jest.fn(),
    status: jest.fn().mockReturnThis(),
  };
  return { req, res };
}

// test case 1: searchRecipes

test('searchRecipes returns empty when no q', async () => {
  const { req, res } = mockReqRes();
  await routes.searchRecipes(req, res);
  expect(res.json).toHaveBeenCalledWith({ recipes: [] });
});

test('searchRecipes returns list when db ok', async () => {
  const rows = [{ original_recipe_id: 1, name: 'Apple Pie' }];
  mockPgQuery.mockResolvedValueOnce({ rows });

  const { req, res } = mockReqRes({ q: 'apple' });
  await routes.searchRecipes(req, res);

  expect(mockPgQuery).toHaveBeenCalledTimes(1);
  expect(res.json).toHaveBeenCalledWith({ recipes: rows });
});

test('searchRecipes handles db error', async () => {
  mockPgQuery.mockRejectedValueOnce(new Error('DB ERR'));
  const { req, res } = mockReqRes({ q: 'apple' });

  await routes.searchRecipes(req, res);

  expect(mockPgQuery).toHaveBeenCalledTimes(1);
  expect(res.status).toHaveBeenCalledWith(500);
});

// test case 2: welcomePage

test('welcomePage returns welcome message', () => {
  const { req, res } = mockReqRes();
  routes.welcomePage(req, res);

  expect(res.json).toHaveBeenCalled();
});

// test case 3: getRandomRecipe


test('getRandomRecipe returns rows', async () => {
  mockPgQuery.mockResolvedValue({
    rows: [{ recipe_id: 1 }],
  });

  const { req, res } = mockReqRes();
  await routes.getRandomRecipe(req, res);

  expect(res.json).toHaveBeenCalledWith([{ recipe_id: 1 }]);
});

test('getRandomRecipe handles db error', async () => {
  mockPgQuery.mockRejectedValue(new Error('ERR'));

  const { req, res } = mockReqRes();
  await routes.getRandomRecipe(req, res);

  expect(res.status).toHaveBeenCalledWith(500);
});

// test case 4: getIngredientNutrition

test('getIngredientNutrition returns [] when no q', async () => {
  const { req, res } = mockReqRes();
  await routes.getIngredientNutrition(req, res);

  expect(res.json).toHaveBeenCalledWith([]);
});

// test case 4.1: getIngredientNutrition when q is provided


test('getIngredientNutrition returns rows when q is provided', async () => {
    const rows = [{ ingredient_name: 'apple', calories: 50 }];
    mockPgQuery.mockResolvedValue({ rows });
  
    const { req, res } = mockReqRes({ q: 'apple' });
    await routes.getIngredientNutrition(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('getIngredientNutrition handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes({ q: 'apple' });
    await routes.getIngredientNutrition(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });
  
  
  // test case 5: getWalmartPrice
 
  
  test('getWalmartPrice returns [] when no q', async () => {
    const { req, res } = mockReqRes();
    await routes.getWalmartPrice(req, res);
  
    expect(res.json).toHaveBeenCalledWith([]);
  });
  
  test('getWalmartPrice returns rows when q provided', async () => {
    const rows = [{ walmart_item_id: '123', price_per_gram: 0.01 }];
    mockPgQuery.mockResolvedValue({ rows });
  
    const { req, res } = mockReqRes({ q: 'apple' });
    await routes.getWalmartPrice(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('getWalmartPrice handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes({ q: 'apple' });
    await routes.getWalmartPrice(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });
  

  // test case 6: searchRecipesByParams
 
  
  test('searchRecipesByParams returns rows', async () => {
    const rows = [{ recipe_id: 1, name: 'Recipe1' }];
    mockPgQuery.mockResolvedValue({ rows });
  
    const { req, res } = mockReqRes({
      ingredients: 'chicken,tomato',
      tags: 'dinner',
      min_price: '1',
      max_price: '10',
      min_calories: '100',
      max_calories: '800',
    });
  
    await routes.searchRecipesByParams(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('searchRecipesByParams handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes({
      ingredients: 'chicken',
    });
  
    await routes.searchRecipesByParams(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });
  
  
// test case 7: getRecipeById
  
  test('getRecipeById returns first row when found', async () => {
    const row = { name: 'Test Recipe' };
    mockPgQuery.mockResolvedValue({ rows: [row] });
  
    const { req, res } = mockReqRes({}, { recipe_id: 123 });
    await routes.getRecipeById(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(row);
  });
  
  test('getRecipeById returns {} when no rows', async () => {
    mockPgQuery.mockResolvedValue({ rows: [] });
  
    const { req, res } = mockReqRes({}, { recipe_id: 999 });
    await routes.getRecipeById(req, res);
  
    expect(res.json).toHaveBeenCalledWith({});
  });
  
  test('getRecipeById handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes({}, { recipe_id: 1 });
    await routes.getRecipeById(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({});
  });
  

  // test case 8: getOneDayMealPlan

  
  test('getOneDayMealPlan returns rows', async () => {
    const rows = [{ meal1: 'A', meal2: 'B', meal3: 'C' }];
    mockPgQuery.mockResolvedValue({ rows });
  
    const { req, res } = mockReqRes();
    await routes.getOneDayMealPlan(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('getOneDayMealPlan handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes();
    await routes.getOneDayMealPlan(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });

  // test case 9: getQuickMealIdeas

  
  test('getQuickMealIdeas returns rows', async () => {
    const rows = [{ name: 'Quick 1' }];
    mockPgQuery.mockResolvedValueOnce({ rows });
    const { req, res } = mockReqRes({ tags: '30-minutes-or-less' });
    await routes.getQuickMealIdeas(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('getQuickMealIdeas handles db error', async () => {
    mockPgQuery.mockRejectedValueOnce(new Error('ERR'));
  
    const { req, res } = mockReqRes({ tags: '30-minutes-or-less' });
    await routes.getQuickMealIdeas(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });
  

  // test case 10: getGoodForGathering

  
  test('getGoodForGathering returns rows', async () => {
    const rows = [{ name: 'Party Dish' }];
    mockPgQuery.mockResolvedValue({ rows });
  
    const { req, res } = mockReqRes();
    await routes.getGoodForGathering(req, res);
  
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(rows);
  });
  
  test('getGoodForGathering handles db error', async () => {
    mockPgQuery.mockRejectedValue(new Error('ERR'));
  
    const { req, res } = mockReqRes();
    await routes.getGoodForGathering(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith([]);
  });
  test('registerUser returns 400 when username or password missing', async () => {
    const { req, res } = mockReqRes();
    await routes.registerUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: 'username and password required',
    });
  });
  
  test('registerUser creates user and returns 201', async () => {
    bcrypt.hash.mockResolvedValueOnce('hashed-password');
  
    mockPgQuery.mockResolvedValueOnce({
      rows: [
        {
          user_id: 1,
          username: 'jay',
          created_at: '2025-01-01T00:00:00.000Z',
        },
      ],
    });
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.registerUser(req, res);
  
    expect(bcrypt.hash).toHaveBeenCalledWith('test123', 10);
    expect(mockPgQuery).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      user_id: 1,
      username: 'jay',
      created_at: '2025-01-01T00:00:00.000Z',
    });
  });
  // register User
  test('registerUser returns 409 when username already exists', async () => {
    mockPgQuery.mockRejectedValueOnce({ code: '23505' });
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.registerUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'username already exists',
    });
  });
  
  test('registerUser returns 500 on other errors', async () => {
    mockPgQuery.mockRejectedValueOnce(new Error('DB error'));
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.registerUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: 'internal server error',
    });
  });
  
  // loginUser

  
  test('loginUser returns 400 when missing username or password', async () => {
    const { req, res } = mockReqRes();
    await routes.loginUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: 'username and password required',
    });
  });
  
  test('loginUser returns 401 when user not found', async () => {
    mockPgQuery.mockResolvedValueOnce({ rows: [] });
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.loginUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'invalid credentials',
    });
  });
  
  test('loginUser returns 401 when password wrong', async () => {
    mockPgQuery.mockResolvedValueOnce({
      rows: [{ user_id: 1, username: 'jay', password_hash: 'hashed' }],
    });
    bcrypt.compare.mockResolvedValueOnce(false); 
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'wrong' };
  
    await routes.loginUser(req, res);
  
    expect(bcrypt.compare).toHaveBeenCalledWith('wrong', 'hashed');
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'invalid credentials',
    });
  });
  
  test('loginUser returns token when login successful', async () => {
    mockPgQuery.mockResolvedValueOnce({
      rows: [{ user_id: 1, username: 'jay', password_hash: 'hashed' }],
    });
    bcrypt.compare.mockResolvedValueOnce(true);
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.loginUser(req, res);
  
    expect(bcrypt.compare).toHaveBeenCalledWith('test123', 'hashed');
    expect(jwt.sign).toHaveBeenCalled(); // 确认生成了 token
    expect(res.status).not.toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      token: 'fake-jwt-token',
      user: { user_id: 1, username: 'jay' },
    });
  });
  
  test('loginUser returns 500 on DB error', async () => {
    mockPgQuery.mockRejectedValueOnce(new Error('DB error'));
  
    const { req, res } = mockReqRes();
    req.body = { username: 'jay', password: 'test123' };
  
    await routes.loginUser(req, res);
  
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: 'internal server error',
    });
  });

  // test case 11: updateRecentRecipes (recent viewed recipes)

test('updateRecentRecipes returns 401 when no user on req', async () => {
  const { req, res } = mockReqRes();
  await routes.updateRecentRecipes(req, res);

  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith({ error: 'unauthorized' });
});

test('updateRecentRecipes returns 400 when recipe_id missing', async () => {
  const { req, res } = mockReqRes();
  req.user = { user_id: 1, username: 'jay' };

  await routes.updateRecentRecipes(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({ error: 'recipe_id is required' });
});

test('updateRecentRecipes inserts/updates and trims to 5 items', async () => {
  const { req, res } = mockReqRes();
  req.user = { user_id: 1, username: 'jay' };
  req.body = { recipe_id: 123 };

  mockPgQuery
    .mockResolvedValueOnce({ rows: [] }) // insert/upsert
    .mockResolvedValueOnce({ rows: [] }); // delete old ones

  await routes.updateRecentRecipes(req, res);

  expect(mockPgQuery).toHaveBeenCalledTimes(2);
  expect(mockPgQuery.mock.calls[0][0]).toMatch(/INSERT INTO user_recent_recipes/i);
  expect(mockPgQuery.mock.calls[1][0]).toMatch(/DELETE FROM user_recent_recipes/i);

  expect(res.json).toHaveBeenCalledWith({ ok: true });
});

test('updateRecentRecipes handles db error', async () => {
  const { req, res } = mockReqRes();
  req.user = { user_id: 1, username: 'jay' };
  req.body = { recipe_id: 123 };

  mockPgQuery.mockRejectedValueOnce(new Error('ERR'));

  await routes.updateRecentRecipes(req, res);

  expect(res.status).toHaveBeenCalledWith(500);
  expect(res.json).toHaveBeenCalledWith({ error: 'internal server error' });
});

// test case 12: getRecentRecipes

test('getRecentRecipes returns 401 when no user on req', async () => {
  const { req, res } = mockReqRes();
  await routes.getRecentRecipes(req, res);

  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith({ error: 'unauthorized' });
});

test('getRecentRecipes returns rows when db ok', async () => {
  const rows = [
    { recipe_id: 1, name: 'Recipe1' },
    { recipe_id: 2, name: 'Recipe2' },
  ];
  mockPgQuery.mockResolvedValueOnce({ rows });

  const { req, res } = mockReqRes();
  req.user = { user_id: 1, username: 'jay' };

  await routes.getRecentRecipes(req, res);

  expect(mockPgQuery).toHaveBeenCalledTimes(1);
  expect(mockPgQuery.mock.calls[0][0]).toMatch(/FROM user_recent_recipes/i);
  expect(res.json).toHaveBeenCalledWith(rows);
});

test('getRecentRecipes handles db error', async () => {
  mockPgQuery.mockRejectedValueOnce(new Error('ERR'));

  const { req, res } = mockReqRes();
  req.user = { user_id: 1, username: 'jay' };

  await routes.getRecentRecipes(req, res);

  expect(res.status).toHaveBeenCalledWith(500);
  expect(res.json).toHaveBeenCalledWith({ error: 'internal server error' });
});