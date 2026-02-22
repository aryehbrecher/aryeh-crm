#!/usr/bin/env python3
"""
CRM Enhancements v2.0
- Smart email parsing for auto-extraction
- Deal scoring and prioritization
- Automation rules and triggers
- Enhanced analytics
"""

import sqlite3
import json
import re
from datetime import datetime, timedelta
from pathlib import Path

DB_PATH = Path(__file__).parent / 'crm_data.db'

class CRMEnhancer:
    def __init__(self):
        self.conn = sqlite3.connect(DB_PATH)
        self.conn.row_factory = sqlite3.Row
        self.cursor = self.conn.cursor()
    
    def enhance_database_schema(self):
        """Add new columns for scoring, automation, metrics."""
        try:
            # Add scoring columns to deals
            self.cursor.execute('''
                ALTER TABLE deals ADD COLUMN lead_score REAL DEFAULT 0
            ''')
            
            self.cursor.execute('''
                ALTER TABLE deals ADD COLUMN urgency_level TEXT DEFAULT 'normal'
            ''')
            
            self.cursor.execute('''
                ALTER TABLE deals ADD COLUMN days_in_stage INTEGER DEFAULT 0
            ''')
            
            self.cursor.execute('''
                ALTER TABLE deals ADD COLUMN automation_alerts TEXT
            ''')
            
            self.cursor.execute('''
                ALTER TABLE deals ADD COLUMN email_last_parsed TIMESTAMP
            ''')
            
            self.conn.commit()
            print("✅ Database schema enhanced")
        except sqlite3.OperationalError as e:
            print(f"Schema already enhanced: {e}")
    
    def extract_deal_data_from_email(self, email_body, subject):
        """Extract deal data from email body and subject."""
        data = {
            'borrower_name': None,
            'loan_amount': None,
            'property_address': None,
            'loan_type': None,
            'status': None,
            'items_needed': []
        }
        
        # Extract borrower name
        name_match = re.search(r'(?:from|name|borrower)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)', email_body, re.IGNORECASE)
        if name_match:
            data['borrower_name'] = name_match.group(1)
        
        # Extract loan amount (look for currency patterns)
        amount_match = re.search(r'\$[\d,]+(?:\.\d{2})?|\d+,\d{3}', email_body)
        if amount_match:
            amount_str = amount_match.group().replace('$', '').replace(',', '')
            try:
                data['loan_amount'] = int(float(amount_str))
            except:
                pass
        
        # Extract property address
        address_match = re.search(r'(\d+\s+[A-Z][a-z\s]+(?:st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road|lane|lane))', email_body, re.IGNORECASE)
        if address_match:
            data['property_address'] = address_match.group(1)
        
        # Detect loan type from subject/body
        if 'fha' in email_body.lower():
            data['loan_type'] = 'FHA'
        elif 'va' in email_body.lower():
            data['loan_type'] = 'VA'
        elif 'usda' in email_body.lower():
            data['loan_type'] = 'USDA'
        elif 'conventional' in email_body.lower():
            data['loan_type'] = 'Conventional'
        
        # Detect stage from subject/body
        if 'disclosure' in email_body.lower() or 'disclosure' in subject.lower():
            data['status'] = 'disclosure'
        elif 'appraisal' in email_body.lower():
            data['status'] = 'appraisal'
        elif 'processing' in email_body.lower():
            data['status'] = 'processing'
        elif 'closing' in email_body.lower():
            data['status'] = 'closing'
        elif 'pre-approval' in email_body.lower() or 'preapproval' in email_body.lower():
            data['status'] = 'pre-approval'
        
        # Extract items needed (bullet points)
        items_pattern = r'[-•\*]\s+(.+?)(?=[-•\*]|$)'
        items_matches = re.findall(items_pattern, email_body, re.MULTILINE)
        if items_matches:
            data['items_needed'] = [item.strip() for item in items_matches if len(item.strip()) > 3]
        
        return data
    
    def calculate_lead_score(self, deal):
        """Calculate priority score (0-100) based on deal metrics."""
        score = 0
        
        # Loan amount: 0-30 points
        if deal['loan_amount']:
            if deal['loan_amount'] > 500000:
                score += 30
            elif deal['loan_amount'] > 350000:
                score += 25
            elif deal['loan_amount'] > 200000:
                score += 20
            else:
                score += 10
        
        # Stage: 0-40 points
        stage_scores = {
            'closing': 40,
            'processing': 35,
            'appraisal': 30,
            'disclosure': 20,
            'pre-approval': 15,
            'new': 10
        }
        score += stage_scores.get(deal.get('status', 'new'), 10)
        
        # Urgency: 0-30 points
        days_in_stage = deal.get('days_in_stage', 0)
        if days_in_stage > 14:
            score += 30  # Stalled deal - priority
        elif days_in_stage > 7:
            score += 20
        else:
            score += 10
        
        return min(score, 100)
    
    def set_urgency_level(self, score):
        """Map score to urgency level."""
        if score >= 80:
            return 'CRITICAL'
        elif score >= 60:
            return 'HIGH'
        elif score >= 40:
            return 'MEDIUM'
        else:
            return 'LOW'
    
    def check_automation_alerts(self, deal):
        """Check if deal needs automation alerts."""
        alerts = []
        
        days_in_stage = deal.get('days_in_stage', 0)
        
        # Alert if deal stalled >7 days
        if days_in_stage > 7:
            alerts.append('STALLED: In stage for 7+ days')
        
        # Alert if items needed not resolved
        if deal.get('items_needed') and len(deal['items_needed']) > 0:
            alerts.append(f'PENDING: {len(deal["items_needed"])} items needed')
        
        # Alert if close to 30-day pre-approval expiration
        if deal.get('status') == 'pre-approval' and 25 <= days_in_stage <= 30:
            alerts.append('EXPIRING: Pre-approval expires soon')
        
        return alerts
    
    def get_dashboard_metrics(self):
        """Get real-time dashboard metrics."""
        try:
            # Total pipeline
            self.cursor.execute('SELECT SUM(loan_amount) as total FROM deals WHERE status != "closing"')
            pipeline = self.cursor.fetchone()['total'] or 0
            
            # Deals by stage
            self.cursor.execute('''
                SELECT status, COUNT(*) as count, SUM(loan_amount) as total
                FROM deals
                GROUP BY status
            ''')
            by_stage = self.cursor.fetchall()
            
            # High-priority deals
            self.cursor.execute('''
                SELECT id, borrower_name, loan_amount, status, lead_score
                FROM deals
                WHERE lead_score >= 80
                ORDER BY lead_score DESC
                LIMIT 5
            ''')
            high_priority = self.cursor.fetchall()
            
            # Days in stage analysis
            self.cursor.execute('''
                SELECT status, AVG(days_in_stage) as avg_days
                FROM deals
                WHERE status != "closing"
                GROUP BY status
            ''')
            stage_times = self.cursor.fetchall()
            
            return {
                'total_pipeline': pipeline,
                'by_stage': [dict(row) for row in by_stage],
                'high_priority': [dict(row) for row in high_priority],
                'stage_times': [dict(row) for row in stage_times]
            }
        except Exception as e:
            print(f"Error getting metrics: {e}")
            return {}
    
    def auto_route_email(self, email_data):
        """Auto-route email to correct deal or create new lead."""
        try:
            # Try to find existing deal by borrower name
            if email_data['borrower_name']:
                self.cursor.execute(
                    'SELECT id FROM deals WHERE borrower_name = ?',
                    (email_data['borrower_name'],)
                )
                deal = self.cursor.fetchone()
                
                if deal:
                    # Update existing deal
                    deal_id = deal['id']
                    self.cursor.execute('''
                        UPDATE deals SET
                        status = ?,
                        email_last_parsed = CURRENT_TIMESTAMP
                        WHERE id = ?
                    ''', (email_data['status'] or 'processing', deal_id))
                    self.conn.commit()
                    return {'action': 'updated', 'deal_id': deal_id}
            
            # No match - create new lead
            self.cursor.execute('''
                INSERT INTO leads (name, email, source, status, loan_amount, property_address)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                email_data['borrower_name'],
                None,  # No email in extraction
                'Email',
                'new',
                email_data['loan_amount'],
                email_data['property_address']
            ))
            self.conn.commit()
            lead_id = self.cursor.lastrowid
            return {'action': 'created_lead', 'lead_id': lead_id}
        
        except Exception as e:
            print(f"Error routing email: {e}")
            return {'action': 'error', 'error': str(e)}
    
    def close(self):
        self.conn.close()

def main():
    print("\n" + "="*60)
    print("CRM ENHANCEMENTS v2.0")
    print("="*60)
    
    enhancer = CRMEnhancer()
    
    # Enhance schema
    enhancer.enhance_database_schema()
    
    # Get current metrics
    metrics = enhancer.get_dashboard_metrics()
    
    print("\n📊 DASHBOARD METRICS:")
    print(f"Total Pipeline: ${metrics.get('total_pipeline', 0):,}")
    print(f"Deals by Stage: {len(metrics.get('by_stage', []))} stages tracked")
    print(f"High Priority Deals: {len(metrics.get('high_priority', []))}")
    
    enhancer.close()
    
    print("\n✅ CRM enhancements complete!")
    print("="*60 + "\n")

if __name__ == "__main__":
    main()
