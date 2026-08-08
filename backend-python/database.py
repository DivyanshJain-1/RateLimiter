import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'backend-python', 'linksnap.db')

def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('PRAGMA journal_mode = WAL;')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS links (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT UNIQUE NOT NULL,
            long_url TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS clicks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            link_id INTEGER NOT NULL,
            clicked_at INTEGER NOT NULL,
            referrer TEXT,
            browser TEXT,
            device TEXT,
            FOREIGN KEY (link_id) REFERENCES links(id)
        );
    ''')
    
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_clicks_link_id ON clicks(link_id);')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_links_code ON links(code);')
    
    conn.commit()
    conn.close()
