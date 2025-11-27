const express = require('express');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
require('dotenv').config();

const { sequelize } = require('./models');

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for Stripe compatibility
  crossOriginEmbedderPolicy: false
}));

// CORS configuration
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps) or from any origin during development
    if (!origin || process.env.NODE_ENV === 'development') {
      return callback(null, true);
    }
    
    // In production, you can restrict to specific domains
    const allowedOrigins = [
      'https://your-app-name.railway.app',
      'https://your-custom-domain.com'
    ];
    
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '../public'), {
  maxAge: '1d', // Cache static assets
  setHeaders: (res, path) => {
    // Set proper MIME types for JS files
    if (path.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript');
    }
  }
}));

// Test database connection
async function testDatabaseConnection() {
    try {
        await sequelize.authenticate();
        console.log('✅ Database connection established successfully.');
        
        // Sync database - use alter in production, force only in development
        if (process.env.NODE_ENV === 'development') {
            await sequelize.sync({ force: false });
        } else {
            await sequelize.sync({ alter: true });
        }
        console.log('✅ Database synchronized successfully.');
    } catch (error) {
        console.error('❌ Unable to connect to the database:', error);
        process.exit(1);
    }
}

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/product'));
app.use('/api/orders', require('./routes/order'));
app.use('/api/stripe', require('./routes/payment'));
app.use('/api/users', require('./routes/users'));

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development',
        version: '1.0.0'
    });
});

// Serve frontend files (SPA support)
app.get('*', (req, res) => {
    // Don't serve HTML for API routes
    if (req.url.startsWith('/api/')) {
        return res.status(404).json({ message: 'API route not found' });
    }
    
    // Serve the main HTML file for all other routes
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Error:', error);
    res.status(500).json({ 
        message: 'Something went wrong!',
        ...(process.env.NODE_ENV === 'development' && { error: error.message })
    });
});

// Handle uncaught exceptions
process.on('unhandledRejection', (err) => {
    console.log('UNHANDLED REJECTION! 💥 Shutting down...');
    console.log(err.name, err.message);
    process.exit(1);
});

process.on('uncaughtException', (err) => {
    console.log('UNCAUGHT EXCEPTION! 💥 Shutting down...');
    console.log(err.name, err.message);
    process.exit(1);
});

const PORT = process.env.PORT || 5000;

// Start server
async function startServer() {
    await testDatabaseConnection();
    
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Server running on port ${PORT}`);
        console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
    });
}

startServer();

module.exports = app;