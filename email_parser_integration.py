#!/usr/bin/env python3
"""
CRM Email Parser Integration
- Parse forwarded emails automatically
- Extract deal data
- Auto-route to deals or create leads
- Minimal input from Aryeh (just forward email)
"""

import sqlite3
import re
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).parent / 'crm_data.db'

class EmailParserIntegration:
    def __init__(self):
        self.conn = sqlite3.connect(DB_PATH)
        self.conn.row_factory = sqlite3.Row
        self.cursor = self.conn.cursor()
    
    def parse_email(self, subject, body):
        """Parse email and extract all deal-relevant data."""
        
        extracted = {
            'borrower_name': None,
            'loan_amount': None,
            'property_address': None,
            'loan_type': None,
            'status': None,
            'items_needed': [],
            'co_borrower': None,
            'interest_rate': None,
        }
        
        # Extract borrower name (from subject or body)
        name_patterns = [
            r'(\w+\s+\w+)(?:\s*-|\s+(?:file|deal|loan))',  # "John Smith - file"
            r'(?:borrower|name)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
            r'^([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s',  # First line
        ]
        
        combined = f"{subject} {body}"
        for pattern in name_patterns:
            match = re.search(pattern, combined, re.IGNORECASE)
            if match:
                extracted['borrower_name'] = match.group(1).strip()
                break
        
        # Extract loan amount
        amount_patterns = [
            r'\$\s*([\d,]+(?:\.\d{2})?)',
            r'([\d,]+\d{3}(?:\.\d{2})?)\s*(?:loan|amount)',
        ]
        for pattern in amount_patterns:
            match = re.search(pattern, body, re.IGNORECASE)
            if match:
                try:
                    extracted['loan_amount'] = int(float(match.group(1).replace(',', '')))
                    break
                except:
                    pass
        
        # Extract property address
        address_pattern = r'(\d+\s+[A-Z][a-z\s]+(?:st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road|lane|ct|court|ln)\.?)'
        match = re.search(address_pattern, body, re.IGNORECASE)
        if match:
            extracted['property_address'] = match.group(1).strip()
        
        # Detect loan type
        loan_types = {
            'FHA': r'\bfha\b',
            'VA': r'\bva\b(?:\s+loan)?',
            'USDA': r'\busda\b',
            'Conventional': r'\bconventional\b',
            'Jumbo': r'\bjumbo\b',
        }
        for ltype, pattern in loan_types.items():
            if re.search(pattern, combined, re.IGNORECASE):
                extracted['loan_type'] = ltype
                break
        
        # Detect stage/status
        stages = {
            'disclosure': r'(?:initial\s+)?disclosure|cd\b',
            'appraisal': r'appraisal|inspection',
            'processing': r'processing|underwriting|review',
            'closing': r'closing|sign|final walk',
            'pre-approval': r'pre[- ]?approval|preapproval',
        }
        for stage, pattern in stages.items():
            if re.search(pattern, combined, re.IGNORECASE):
                extracted['status'] = stage
                break
        
        # Extract items needed (bullet points or lists)
        items_patterns = [
            r'[-•\*]\s*(.+?)(?=[-•\*]|\n|$)',
            r'\d+\.\s*(.+?)(?=\n|$)',
        ]
        items = []
        for pattern in items_patterns:
            matches = re.findall(pattern, body, re.MULTILINE | re.IGNORECASE)
            items.extend([m.strip() for m in matches if len(m.strip()) > 5])
        
        extracted['items_needed'] = list(set(items))[:10]  # Remove duplicates, limit to 10
        
        # Extract interest rate
        rate_match = re.search(r'(\d+\.\d{2,3})%?\s*(?:rate|interest)', body, re.IGNORECASE)
        if rate_match:
            extracted['interest_rate'] = float(rate_match.group(1))
        
        # Extract co-borrower
        co_match = re.search(r'(?:co[- ]?borrower|spouse|co[- ]?applicant)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)', body, re.IGNORECASE)
        if co_match:
            extracted['co_borrower'] = co_match.group(1).strip()
        
        return extracted
    
    def calculate_score(self, extracted_data):
        """Calculate deal priority score (0-100)."""
        score = 0
        
        # Loan amount scoring
        if extracted_data['loan_amount']:
            amount = extracted_data['loan_amount']
            if amount > 500000:
                score += 30
            elif amount > 350000:
                score += 25
            elif amount > 200000:
                score += 20
            else:
                score += 10
        
        # Stage scoring
        stage_scores = {
            'closing': 40,
            'processing': 35,
            'appraisal': 30,
            'disclosure': 20,
            'pre-approval': 15,
        }
        score += stage_scores.get(extracted_data['status'], 10)
        
        # Has items needed (indicator of active deal)
        if extracted_data['items_needed']:
            score += 15
        
        return min(score, 100)
    
    def update_or_create_deal(self, extracted_data):
        """Update existing deal or create new lead."""
        try:
            # Try to find matching deal
            if extracted_data['borrower_name']:
                self.cursor.execute(
                    'SELECT id FROM deals WHERE borrower_name LIKE ?',
                    (f"%{extracted_data['borrower_name']}%",)
                )
                deal = self.cursor.fetchone()
                
                if deal:
                    # Update existing deal
                    score = self.calculate_score(extracted_data)
                    self.cursor.execute('''
                        UPDATE deals SET
                        status = COALESCE(?, status),
                        interest_rate = COALESCE(?, interest_rate),
                        lead_score = ?,
                        email_last_parsed = CURRENT_TIMESTAMP
                        WHERE id = ?
                    ''', (
                        extracted_data['status'],
                        extracted_data['interest_rate'],
                        score,
                        deal['id']
                    ))
                    self.conn.commit()
                    return {
                        'action': 'UPDATED',
                        'deal_id': deal['id'],
                        'score': score
                    }
            
            # Create new lead
            score = self.calculate_score(extracted_data)
            self.cursor.execute('''
                INSERT INTO leads (name, email, source, status, loan_amount, property_address)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                extracted_data['borrower_name'] or 'Unknown',
                None,
                'Email Forward',
                'new',
                extracted_data['loan_amount'],
                extracted_data['property_address']
            ))
            self.conn.commit()
            lead_id = self.cursor.lastrowid
            
            return {
                'action': 'CREATED_LEAD',
                'lead_id': lead_id,
                'score': score
            }
        
        except Exception as e:
            return {'action': 'ERROR', 'error': str(e)}
    
    def close(self):
        self.conn.close()

# Example usage
if __name__ == "__main__":
    parser = EmailParserIntegration()
    
    # Test with sample email
    sample_subject = "Herzka Deal - 5025124038 - 4 Villa Lane"
    sample_body = """
    Borrower: John Herzka
    Co-Borrower: Jane Herzka
    Property: 4 Villa Lane, Springfield, IL 62701
    Loan Amount: $450,000
    Loan Type: Conventional
    Status: Disclosure Stage
    Interest Rate: 6.5%
    
    Items Needed:
    - Verification of Employment (VOE)
    - Last 2 months pay stubs
    - Bank statements (last 60 days)
    - Tax returns (last 2 years)
    - ID verification
    """
    
    extracted = parser.parse_email(sample_subject, sample_body)
    result = parser.update_or_create_deal(extracted)
    
    print("\nEMAIL PARSER TEST:")
    print(f"Extracted: {extracted['borrower_name']}")
    print(f"Amount: ${extracted['loan_amount']:,}")
    print(f"Status: {extracted['status']}")
    print(f"Items: {len(extracted['items_needed'])} items needed")
    print(f"Result: {result}")
    
    parser.close()
