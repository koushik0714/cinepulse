import sqlite3
import os

def dump_db(db_path):
    if not os.path.exists(db_path):
        print(f"Database {db_path} does not exist.")
        return
    
    print(f"--- Database: {db_path} ---")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = cursor.fetchall()
    
    for table_name in tables:
        table_name = table_name[0]
        if table_name == 'sqlite_sequence': continue
        print(f"\nTable: {table_name}")
        cursor.execute(f"SELECT * FROM {table_name}")
        rows = cursor.fetchall()
        for row in rows:
            print(row)
    conn.close()

dump_db('cinepulse.db')
dump_db('instance/cinepulse.db')
