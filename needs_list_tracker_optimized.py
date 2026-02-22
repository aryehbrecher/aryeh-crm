#!/usr/bin/env python3
"""
Optimized Needs List Tracker
- Priority: Track what clients need with laser focus
- Auto-categorize items (documents, verification, signatures, etc.)
- Generate daily summaries per client
- Flag overdue items
"""

import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

DB_PATH = Path(__file__).parent / 'crm_data.db'

class NeedsListTracker:
    def __init__(self):
        self.conn = sqlite3.connect(DB_PATH)
        self.conn.row_factory = sqlite3.Row
        self.cursor = self.conn.cursor()
    
    def create_needs_tables(self):
        """Create optimized needs tracking schema."""
        
        # Items needed per deal
        self.cursor.execute('''
            CREATE TABLE IF NOT EXISTS deal_needs (
                id INTEGER PRIMARY KEY,
                deal_id INTEGER,
                item TEXT NOT NULL,
                category TEXT,  -- documents, verification, signatures, other
                priority TEXT DEFAULT 'normal',  -- critical, high, normal, low
                due_date DATE,
                status TEXT DEFAULT 'pending',  -- pending, received, verified
                received_date TIMESTAMP,
                notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (deal_id) REFERENCES deals(id)
            )
        ''')
        
        # Auto-categorization rules
        self.cursor.execute('''
            CREATE TABLE IF NOT EXISTS item_categories (
                id INTEGER PRIMARY KEY,
                keyword TEXT,
                category TEXT,
                priority TEXT
            )
        ''')
        
        self.conn.commit()
        self._seed_categories()
    
    def _seed_categories(self):
        """Seed auto-categorization rules."""
        categories = [
            ('pay stub', 'documents', 'high'),
            ('bank statement', 'documents', 'high'),
            ('tax return', 'documents', 'high'),
            ('ID', 'verification', 'critical'),
            ('employment', 'verification', 'high'),
            ('signature', 'signatures', 'critical'),
            ('disclosure', 'signatures', 'high'),
            ('appraisal', 'documents', 'high'),
            ('title', 'documents', 'high'),
            ('insurance', 'documents', 'normal'),
            ('cd', 'documents', 'high'),
        ]
        
        try:
            for keyword, category, priority in categories:
                self.cursor.execute(
                    'INSERT OR IGNORE INTO item_categories (keyword, category, priority) VALUES (?, ?, ?)',
                    (keyword, category, priority)
                )
            self.conn.commit()
        except:
            pass
    
    def auto_categorize_item(self, item_text):
        """Auto-categorize item based on keywords."""
        item_lower = item_text.lower()
        
        # Check against seed categories
        self.cursor.execute(
            'SELECT category, priority FROM item_categories WHERE INSTR(?, keyword) > 0 LIMIT 1',
            (item_lower,)
        )
        result = self.cursor.fetchone()
        
        if result:
            return {
                'category': result['category'],
                'priority': result['priority']
            }
        
        # Default categorization
        if 'sign' in item_lower or 'sig' in item_lower:
            return {'category': 'signatures', 'priority': 'critical'}
        elif any(word in item_lower for word in ['id', 'verify', 'employment', 'verify']):
            return {'category': 'verification', 'priority': 'high'}
        else:
            return {'category': 'documents', 'priority': 'normal'}
    
    def add_needs_item(self, deal_id, item_text, due_date=None):
        """Add item needed for deal (auto-categorized)."""
        cat_info = self.auto_categorize_item(item_text)
        
        self.cursor.execute('''
            INSERT INTO deal_needs (deal_id, item, category, priority, due_date, status)
            VALUES (?, ?, ?, ?, ?, 'pending')
        ''', (deal_id, item_text, cat_info['category'], cat_info['priority'], due_date))
        
        self.conn.commit()
        return self.cursor.lastrowid
    
    def get_deal_needs_summary(self, deal_id):
        """Get formatted needs summary for a deal."""
        self.cursor.execute('''
            SELECT item, category, priority, status, due_date
            FROM deal_needs
            WHERE deal_id = ? AND status = 'pending'
            ORDER BY 
                CASE priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
                due_date ASC
        ''', (deal_id,))
        
        items = self.cursor.fetchall()
        
        summary = {
            'total_pending': len(items),
            'by_category': {},
            'by_priority': {},
            'overdue': [],
            'items': []
        }
        
        today = datetime.now().date()
        
        for item in items:
            item_dict = dict(item)
            
            # Count by category
            cat = item['category']
            summary['by_category'][cat] = summary['by_category'].get(cat, 0) + 1
            
            # Count by priority
            pri = item['priority']
            summary['by_priority'][pri] = summary['by_priority'].get(pri, 0) + 1
            
            # Check if overdue
            if item['due_date']:
                due = datetime.strptime(item['due_date'], '%Y-%m-%d').date()
                if due < today:
                    summary['overdue'].append(item['item'])
            
            summary['items'].append(item_dict)
        
        return summary
    
    def mark_item_received(self, item_id):
        """Mark item as received."""
        self.cursor.execute('''
            UPDATE deal_needs
            SET status = 'received', received_date = CURRENT_TIMESTAMP
            WHERE id = ?
        ''', (item_id,))
        self.conn.commit()
    
    def generate_daily_email_report(self):
        """Generate needs summary for all active deals."""
        self.cursor.execute('''
            SELECT d.id, d.borrower_name, d.status, COUNT(n.id) as pending_items
            FROM deals d
            LEFT JOIN deal_needs n ON d.id = n.deal_id AND n.status = 'pending'
            WHERE d.status != 'closing'
            GROUP BY d.id
            HAVING pending_items > 0
            ORDER BY pending_items DESC
        ''')
        
        deals = self.cursor.fetchall()
        
        report = "DAILY NEEDS SUMMARY\n"
        report += "=" * 50 + "\n\n"
        
        total_items = 0
        
        for deal in deals:
            summary = self.get_deal_needs_summary(deal['id'])
            report += f"{deal['borrower_name']} ({deal['status']})\n"
            report += f"Items needed: {summary['total_pending']}\n"
            
            if summary['overdue']:
                report += f"⚠️ OVERDUE: {', '.join(summary['overdue'])}\n"
            
            for item in summary['items'][:5]:  # Show top 5
                report += f"  - {item['item']} ({item['category']}, {item['priority']})\n"
            
            report += "\n"
            total_items += summary['total_pending']
        
        report += f"\nTOTAL PENDING ITEMS: {total_items}\n"
        
        return report
    
    def close(self):
        self.conn.close()

if __name__ == "__main__":
    tracker = NeedsListTracker()
    tracker.create_needs_tables()
    
    print("✅ Needs list tracker optimized and ready!")
    print("\nFeatures:")
    print("  - Auto-categorize items (documents, verification, signatures)")
    print("  - Priority-based sorting (critical → normal)")
    print("  - Track receipt dates + status")
    print("  - Flag overdue items")
    print("  - Generate daily email summaries")
    
    tracker.close()
