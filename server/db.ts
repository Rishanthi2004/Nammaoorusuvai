import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'restaurant.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      category TEXT NOT NULL,
      dietary_type TEXT NOT NULL DEFAULT 'veg',
      image_url TEXT NOT NULL DEFAULT '',
      is_popular INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id),
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_notes TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'paid',
      payment_reference TEXT NOT NULL,
      gateway_order_id TEXT NOT NULL DEFAULT '',
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      tax INTEGER NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INTEGER,
      item_name TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pickup_slot_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pickup_date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(pickup_date, meal_type, slot_time)
    );

    CREATE TABLE IF NOT EXISTS preorders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      pickup_date TEXT NOT NULL,
      pickup_slot TEXT NOT NULL,
      special_instructions TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Paid',
      payment_reference TEXT NOT NULL,
      gateway_order_id TEXT NOT NULL DEFAULT '',
      subtotal INTEGER NOT NULL,
      packaging_fee INTEGER NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS preorder_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      preorder_id INTEGER NOT NULL REFERENCES preorders(id) ON DELETE CASCADE,
      menu_item_id INTEGER,
      item_name TEXT NOT NULL,
      dietary_type TEXT NOT NULL DEFAULT 'veg',
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL DEFAULT 'admin',
      password_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const categoryCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  if (categoryCount.count === 0) {
    const insertCategory = db.prepare('INSERT INTO categories (name, sort_order) VALUES (?, ?)');
    const defaultCategories: Array<[string, number]> = [
      ['Veg', 1],
      ['Non-Veg', 2],
      ['Drinks', 3],
      ['Desserts', 4],
    ];
    for (const [name, order] of defaultCategories) {
      insertCategory.run(name, order);
    }
  }

  const seedMenu: Array<[string, string, number, string, string, string, number, number]> = [
    [
      'Ghee Roast Masala Dosa',
      'Crisp stone-ground rice and lentil crepe brushed with cow ghee, filled with spiced potato masala, coconut chutney, and sambar.',
      210,
      'Veg',
      'veg',
      '/src/assets/images/dish_breakfast_masala_dosa_1795855171514.jpg',
      1,
      1,
    ],
    [
      'Mallige Idli & Medu Vada',
      'Three steamed jasmine-soft idlis paired with two crispy urad dal medu vadas, coconut & tomato chutneys, and hot sambar.',
      160,
      'Veg',
      'veg',
      '/src/assets/images/dish_south_idli_vada_1795856366902.jpg',
      1,
      1,
    ],
    [
      'Mylapore Banana Leaf Meals',
      'Traditional South Indian thali with steamed ponni rice, drumstick sambar, pepper rasam, kootu, poriyal, appalam, curd, and payasam.',
      290,
      'Veg',
      'veg',
      '/src/assets/images/dish_lunch_veg_thali_1795855171558.jpg',
      1,
      1,
    ],
    [
      'Appam & Coconut Vegetable Stew',
      'Lace-edged fermented rice hoppers served with gentle first-press coconut milk stew tempered with ginger and curry leaves.',
      240,
      'Veg',
      'veg',
      '/src/assets/images/dish_south_appam_stew_1795857114670.jpg',
      0,
      1,
    ],
    [
      'Chettinad Pepper Chicken & Parotta',
      'Free-range chicken braised with roasted Tellicherry black pepper, fennel, and curry leaves, served with flaky Malabar parotta.',
      360,
      'Non-Veg',
      'non-veg',
      '/src/assets/images/dish_south_chettinad_chicken_1795856367698.jpg',
      1,
      1,
    ],
    [
      'Ambur Chicken Dum Biryani',
      'Aromatic seeraga samba rice slow-cooked on dum with spiced chicken, fresh mint, and roasted brinjal pachadi.',
      380,
      'Non-Veg',
      'non-veg',
      '/src/assets/images/dish_dinner_chicken_biryani_1795855172641.jpg',
      1,
      1,
    ],
    [
      'Malabar Meen Moilee',
      'Wild-caught coastal seer fish simmered gently in fresh coconut milk, turmeric, green chillies, and kokum.',
      440,
      'Non-Veg',
      'non-veg',
      '/src/assets/images/dish_south_meen_moilee_1795857114371.jpg',
      0,
      1,
    ],
    [
      'Madurai Mutton Sukka',
      'Tender slow-roasted goat tossed with crushed shallots, freshly cracked black pepper, and hand-ground Chettinad spices.',
      460,
      'Non-Veg',
      'non-veg',
      '/src/assets/images/dish_south_mutton_sukka_1795857114854.jpg',
      0,
      1,
    ],
    [
      'Kumbakonam Brass Filter Kaapi',
      'Chikmagalur peaberry roast slow-dripped in traditional brass and frothed in a davara tumbler with farm milk.',
      95,
      'Drinks',
      'veg',
      '/src/assets/images/dish_coffee_filter_kaapi_1795855172442.jpg',
      1,
      1,
    ],
    [
      'Neer Mor (Spiced Buttermilk)',
      'Chilled clay-pot buttermilk whisked with crushed ginger, green chilli, hing, coriander, and tempered curry leaves.',
      85,
      'Drinks',
      'veg',
      '/src/assets/images/dish_south_neer_mor_1795857115866.jpg',
      0,
      1,
    ],
    [
      'Elaneer Payasam',
      'Chilled tender coconut milk pudding folded with soft coconut pulp, green cardamom, and ghee-roasted cashews.',
      195,
      'Desserts',
      'veg',
      '/src/assets/images/dish_south_elaneer_payasam_1795856368189.jpg',
      1,
      1,
    ],
    [
      'Mysore Pak & Rava Kesari Duo',
      'Melt-in-the-mouth pure ghee Mysore pak served alongside saffron-scented pineapple rava kesari.',
      175,
      'Desserts',
      'veg',
      '/src/assets/images/dish_south_mysore_pak_1795857116232.jpg',
      0,
      1,
    ],
  ];

  const menuCount = db.prepare('SELECT COUNT(*) as count FROM menu_items').get() as { count: number };
  const hasLegacySeed = Boolean(
    db.prepare("SELECT id FROM menu_items WHERE name = 'Charred Herb Paneer Tikka'").get()
  );
  const emptyImageSeedCount = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM menu_items WHERE image_url = '' AND name IN ('Appam & Coconut Vegetable Stew', 'Bisi Bele Bath & Khara Boondi', 'Malabar Meen Moilee', 'Madurai Mutton Sukka', 'Neer Mor (Spiced Buttermilk)', 'Madurai Jigarthanda', 'Mysore Pak & Rava Kesari Duo')"
      )
      .get() as { c: number }
  ).c;
  const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  const preorderCount = (db.prepare('SELECT COUNT(*) as c FROM preorders').get() as { c: number }).c;

  const shouldReseed = (hasLegacySeed || emptyImageSeedCount > 0) && orderCount === 0 && preorderCount === 0;

  if (menuCount.count === 0 || shouldReseed) {
    const insertItem = db.prepare(`
      INSERT INTO menu_items (name, description, price, category, dietary_type, image_url, is_popular, is_available)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedTx = db.transaction((items: typeof seedMenu) => {
      if (shouldReseed) {
        db.prepare('DELETE FROM menu_items').run();
      }
      for (const item of items) {
        insertItem.run(...item);
      }
    });
    seedTx(seedMenu);
  }
}

export default db;
