-- FindIt tables. Safe to run repeatedly: nothing is dropped or overwritten.
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS locations (
  location_id INT AUTO_INCREMENT PRIMARY KEY,
  location_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS items (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category_id INT NOT NULL,
  location_id INT NOT NULL,
  item_name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  item_type ENUM('lost','found') NOT NULL,
  item_date DATE NOT NULL,
  status ENUM('open','claimed','returned','closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id),
  FOREIGN KEY (category_id) REFERENCES categories(category_id),
  FOREIGN KEY (location_id) REFERENCES locations(location_id)
);

CREATE TABLE IF NOT EXISTS claims (
  claim_id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  claimant_id INT NOT NULL,
  claim_description TEXT NOT NULL,
  claim_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  claim_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(item_id),
  FOREIGN KEY (claimant_id) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS claim_updates (
  update_id INT AUTO_INCREMENT PRIMARY KEY,
  claim_id INT NOT NULL,
  updated_by INT NOT NULL,
  old_status VARCHAR(20) NOT NULL,
  new_status VARCHAR(20) NOT NULL,
  remarks VARCHAR(1000),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (claim_id) REFERENCES claims(claim_id),
  FOREIGN KEY (updated_by) REFERENCES users(user_id)
);

INSERT IGNORE INTO categories (category_name) VALUES
  ('Electronics'), ('Accessories'), ('Documents'), ('Books'), ('Clothing'), ('Other');

INSERT IGNORE INTO locations (location_name) VALUES
  ('Library'), ('Main Canteen'), ('Computer Science Block'), ('Auditorium'),
  ('Sports Complex'), ('Parking Area'), ('Hostel'), ('Other');
