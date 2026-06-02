const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Admin = require('../models/Admin');

const seedAdmin = async () => {
    try {
        console.log('Connecting to MongoDB...');
        const connStr = process.env.MONGO_URI;
        if (!connStr) {
            console.error('Error: MONGO_URI is not defined in backend/.env file');
            process.exit(1);
        }
        await mongoose.connect(connStr);
        console.log('MongoDB connected successfully.');

        const email = 'admin@smartai.com';
        const defaultPassword = 'Admin@123';

        // Check if admin already exists
        const adminExists = await Admin.findOne({ email });
        if (adminExists) {
            console.log(`Admin account with email "${email}" already exists.`);
            process.exit(0);
        }

        // Hash default password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(defaultPassword, salt);

        // Create admin
        await Admin.create({
            fullName: 'System Administrator',
            email,
            password: hashedPassword,
            role: 'admin',
            phone: '+1234567890'
        });

        console.log('----------------------------------------------------');
        console.log('✅ Admin Account Seeded Successfully!');
        console.log(`Email:    ${email}`);
        console.log(`Password: ${defaultPassword}`);
        console.log('----------------------------------------------------');

        process.exit(0);
    } catch (err) {
        console.error('Error seeding admin:', err);
        process.exit(1);
    }
};

seedAdmin();
