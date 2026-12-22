-- FindIt Campus Lost & Found Portal - Demonstration Seed Data
-- Safe to run on the existing findit_db schema without dropping or overwriting existing records.
--
-- Demo credentials created by this script (hashed with bcrypt):
--   Admin:   admin@campus.edu        / Admin@123
--   Student: aarav.sharma@campus.edu / Student@123
--   Student: priya.nair@campus.edu   / Student@123
--   Student: rohan.verma@campus.edu  / Student@123

USE findit_db;

-- Ensure core categories exist without altering existing rows
INSERT IGNORE INTO categories (category_name) VALUES
  ('Electronics'),
  ('Accessories'),
  ('Documents'),
  ('Books'),
  ('Clothing'),
  ('Other');

-- Ensure campus locations exist without altering existing rows
INSERT IGNORE INTO locations (location_name) VALUES
  ('Library'),
  ('Main Canteen'),
  ('Computer Science Block'),
  ('Auditorium'),
  ('Sports Complex'),
  ('Parking Area'),
  ('Hostel'),
  ('Other');

-- Seed sample users (skip if email already exists)
INSERT IGNORE INTO users (name, email, password, role) VALUES
  (
    'Campus Security Admin',
    'admin@campus.edu',
    '$2b$10$IsxlUwDSn5V0HZnA3PvuqOmImoiIkieluBUtjKok6fzF.K5PLZuuq',
    'admin'
  ),
  (
    'Aarav Sharma',
    'aarav.sharma@campus.edu',
    '$2b$10$qOf9krTgsPVz2zB7422e.emO8CJhfaTu3TMSc1HNglaPuLHyU2sau',
    'user'
  ),
  (
    'Priya Nair',
    'priya.nair@campus.edu',
    '$2b$10$qOf9krTgsPVz2zB7422e.emO8CJhfaTu3TMSc1HNglaPuLHyU2sau',
    'user'
  ),
  (
    'Rohan Verma',
    'rohan.verma@campus.edu',
    '$2b$10$qOf9krTgsPVz2zB7422e.emO8CJhfaTu3TMSc1HNglaPuLHyU2sau',
    'user'
  );

-- Seed sample lost and found items (only if item_name does not already exist)
INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'aarav.sharma@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Electronics' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Library' LIMIT 1),
  'Silver Casio Scientific Calculator (fx-991EX)',
  'Left on the second-floor quiet study desk near the reference shelves. Has a small blue sticker on the back cover.',
  'lost',
  DATE_SUB(CURDATE(), INTERVAL 4 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Silver Casio Scientific Calculator (fx-991EX)'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'priya.nair@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Accessories' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Main Canteen' LIMIT 1),
  'Matte Black Stainless Steel Water Bottle',
  'Found near the beverage counter after lunch hours. Insulated 750ml bottle with a carabiner clip attached to the lid.',
  'found',
  DATE_SUB(CURDATE(), INTERVAL 3 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Matte Black Stainless Steel Water Bottle'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'rohan.verma@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Electronics' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Computer Science Block' LIMIT 1),
  'Sony Wireless Earbuds Charging Case',
  'Found outside Lab 304 on the bench. Charcoal grey charging case with one earbud inside and a woven USB-C strap.',
  'found',
  DATE_SUB(CURDATE(), INTERVAL 2 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Sony Wireless Earbuds Charging Case'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'priya.nair@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Documents' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Auditorium' LIMIT 1),
  'Student ID Card & Library Pass Holder',
  'Lost during the afternoon seminar in Row G. Clear vertical badge sleeve on a dark green campus lanyard.',
  'lost',
  DATE_SUB(CURDATE(), INTERVAL 5 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Student ID Card & Library Pass Holder'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'aarav.sharma@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Books' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Computer Science Block' LIMIT 1),
  'Database System Concepts (7th Ed.) Notebook & Textbook',
  'Found in Lecture Hall 2 with handwritten ER diagram notes tucked inside Chapter 6.',
  'found',
  DATE_SUB(CURDATE(), INTERVAL 6 DAY),
  'claimed'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Database System Concepts (7th Ed.) Notebook & Textbook'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'rohan.verma@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Clothing' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Sports Complex' LIMIT 1),
  'Navy Blue Zip-Up Windbreaker Jacket',
  'Found folded on the bleachers near the indoor badminton court. Size M with white piping along the sleeves.',
  'found',
  DATE_SUB(CURDATE(), INTERVAL 1 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Navy Blue Zip-Up Windbreaker Jacket'
);

INSERT INTO items (user_id, category_id, location_id, item_name, description, item_type, item_date, status)
SELECT
  (SELECT user_id FROM users WHERE email = 'priya.nair@campus.edu' LIMIT 1),
  (SELECT category_id FROM categories WHERE category_name = 'Accessories' LIMIT 1),
  (SELECT location_id FROM locations WHERE location_name = 'Parking Area' LIMIT 1),
  'Leather Keychain with Two Brass Keys & Hostel Tag',
  'Misplaced near the bicycle stand outside Gate 2 around 5:30 PM.',
  'lost',
  DATE_SUB(CURDATE(), INTERVAL 2 DAY),
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM items WHERE item_name = 'Leather Keychain with Two Brass Keys & Hostel Tag'
);

-- Seed sample claims (pending and approved)
INSERT INTO claims (item_id, claimant_id, claim_description, claim_status)
SELECT
  (SELECT item_id FROM items WHERE item_name = 'Sony Wireless Earbuds Charging Case' LIMIT 1),
  (SELECT user_id FROM users WHERE email = 'aarav.sharma@campus.edu' LIMIT 1),
  'The left earbud is missing from the case because I still have it in my backpack, and there is a tiny scratch near the USB-C charging port.',
  'pending'
WHERE NOT EXISTS (
  SELECT 1 FROM claims cl
  JOIN items i ON cl.item_id = i.item_id
  WHERE i.item_name = 'Sony Wireless Earbuds Charging Case'
);

INSERT INTO claims (item_id, claimant_id, claim_description, claim_status)
SELECT
  (SELECT item_id FROM items WHERE item_name = 'Database System Concepts (7th Ed.) Notebook & Textbook' LIMIT 1),
  (SELECT user_id FROM users WHERE email = 'rohan.verma@campus.edu' LIMIT 1),
  'My name "Rohan V." is written on the inside front cover and the sticky notes in Chapter 6 cover normalization and BCNF.',
  'approved'
WHERE NOT EXISTS (
  SELECT 1 FROM claims cl
  JOIN items i ON cl.item_id = i.item_id
  WHERE i.item_name = 'Database System Concepts (7th Ed.) Notebook & Textbook'
);

-- Seed corresponding claim_updates audit record for the approved claim
INSERT INTO claim_updates (claim_id, updated_by, old_status, new_status, remarks)
SELECT
  cl.claim_id,
  (SELECT user_id FROM users WHERE email = 'admin@campus.edu' LIMIT 1),
  'pending',
  'approved',
  'Verified student name inside front cover and notebook contents at the security desk.'
FROM claims cl
JOIN items i ON cl.item_id = i.item_id
WHERE i.item_name = 'Database System Concepts (7th Ed.) Notebook & Textbook'
  AND cl.claim_status = 'approved'
  AND NOT EXISTS (
    SELECT 1 FROM claim_updates cu WHERE cu.claim_id = cl.claim_id
  );
