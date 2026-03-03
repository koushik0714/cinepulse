import sqlite3
import os

def dump_db(db_path, output_file):
    if not os.path.exists(db_path):
        return
    
    with open(output_file, 'a') as f:
        f.write(f"--- Database: {db_path} ---\n")
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = cursor.fetchall()
        
        for table_name in tables:
            table_name = table_name[0]
            if table_name == 'sqlite_sequence': continue
            f.write(f"\nTable: {table_name}\n")
            cursor.execute(f"SELECT * FROM {table_name}")
            rows = cursor.fetchall()
            for row in rows:
                f.write(f"{row}\n")
        conn.close()
        f.write("\n")

if os.path.exists('db_dump.txt'):
    os.remove('db_dump.txt')

dump_db('cinepulse.db', 'db_dump.txt')
dump_db('instance/cinepulse.db', 'db_dump.txt')
print("Dump completed.")
