#!/usr/bin/env python3
"""
Telegram CRM Bot - with PDF parsing
"""

import json
import sqlite3
import re
from pathlib import Path
import urllib.request
import urllib.error
import time
import tempfile
import os

try:
    import PyPDF2
    PDF_SUPPORT = True
except:
    PDF_SUPPORT = False

BOT_TOKEN = "8447206044:AAFkPaxhKJQshaLyRe6Z4H7VehzUQBzk7KY"
CHAT_ID = "8464839233"
DB_PATH = Path(__file__).parent / 'crm_data.db'
API_URL = f"https://api.telegram.org/bot{BOT_TOKEN}"

class TelegramCRMBot:
    def __init__(self):
        self.last_update_id = 0
    
    def download_pdf(self, file_id):
        """Download PDF from Telegram"""
        try:
            file_url = f"{API_URL}/getFile?file_id={file_id}"
            req = urllib.request.Request(file_url)
            response = urllib.request.urlopen(req)
            file_data = json.loads(response.read())
            file_path = file_data['result']['file_path']
            download_url = f"https://api.telegram.org/file/bot{BOT_TOKEN}/{file_path}"
            
            with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp:
                pdf_data = urllib.request.urlopen(download_url).read()
                tmp.write(pdf_data)
                return tmp.name
        except Exception as e:
            print(f"Error downloading PDF: {e}")
            return None
    
    def extract_text_from_pdf(self, pdf_path):
        """Extract text from PDF"""
        if not PDF_SUPPORT:
            return ""
        
        try:
            text = ""
            with open(pdf_path, 'rb') as pdf_file:
                reader = PyPDF2.PdfReader(pdf_file)
                for page in reader.pages:
                    text += page.extract_text()
            os.remove(pdf_path)
            return text
        except Exception as e:
            print(f"Error extracting PDF: {e}")
            return ""
    
    def extract_lead_data(self, text):
        """Extract lead data from text"""
        data = {
            'name': None,
            'email': None,
            'phone': None,
            'loan_amount': None,
            'property_address': None,
            'stage': None,
            'items_needed': None,
            'source': None
        }
        
        lines = text.split('\n')
        for line in lines:
            if ':' in line:
                key, value = line.split(':', 1)
                key = key.strip().lower()
                value = value.strip()
                
                if 'name' in key:
                    data['name'] = value
                elif 'email' in key:
                    data['email'] = value
                elif 'phone' in key:
                    data['phone'] = value
                elif 'loan' in key:
                    data['loan_amount'] = value
                elif 'property' in key or 'address' in key:
                    data['property_address'] = value
                elif 'stage' in key:
                    data['stage'] = value
                elif 'item' in key or 'need' in key:
                    data['items_needed'] = value
                elif 'referral' in key or 'source' in key:
                    data['source'] = value
        
        return data
    
    def validate_lead_data(self, data):
        """Validate that we have minimum required data"""
        return bool(data.get('name') or data.get('email'))
    
    def send_confirmation(self, lead_name, details=""):
        """Send confirmation to user"""
        try:
            if details:
                message = f"✅ **Added to CRM:** {lead_name}\n{details}"
            else:
                message = f"✅ **Added to CRM:** {lead_name}"
            
            url = f"{API_URL}/sendMessage"
            data = json.dumps({
                'chat_id': CHAT_ID,
                'text': message,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
            urllib.request.urlopen(req)
            return True
        except Exception as e:
            print(f"Error sending confirmation: {e}")
            return False
    
    def send_error(self, error_text):
        """Send error message"""
        try:
            url = f"{API_URL}/sendMessage"
            data = json.dumps({
                'chat_id': CHAT_ID,
                'text': error_text,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
            urllib.request.urlopen(req)
        except:
            pass
    
    def insert_lead_to_crm(self, lead_data):
        """Insert lead into database and send confirmation"""
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            cursor.execute(
                'INSERT INTO leads (name, email, phone, loan_amount, property_address, stage, items_needed, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                (lead_data['name'], lead_data['email'], lead_data['phone'], lead_data['loan_amount'], 
                 lead_data['property_address'], lead_data['stage'], lead_data['items_needed'], lead_data['source'])
            )
            conn.commit()
            conn.close()
            
            # Send confirmation with details
            details = []
            if lead_data['email']:
                details.append(f"📧 {lead_data['email']}")
            if lead_data['phone']:
                details.append(f"📱 {lead_data['phone']}")
            if lead_data['loan_amount']:
                details.append(f"💰 {lead_data['loan_amount']}")
            if lead_data['stage']:
                details.append(f"📊 Stage: {lead_data['stage']}")
            
            details_str = "\n".join(details) if details else ""
            self.send_confirmation(lead_data['name'], details_str)
            
            return True
        except Exception as e:
            print(f"Error inserting lead: {e}")
            return False
    
    def get_updates(self):
        """Get new messages"""
        try:
            url = f"{API_URL}/getUpdates?offset={self.last_update_id + 1}&timeout=30"
            response = urllib.request.urlopen(url)
            data = json.loads(response.read())
            return data.get('result', [])
        except Exception as e:
            print(f"Error fetching updates: {e}")
            return []
    
    def run_polling(self):
        """Run bot in polling mode"""
        print("="*70)
        print("TELEGRAM CRM BOT")
        print("="*70)
        print(f"Bot listening. PDF support: {PDF_SUPPORT}\n")
        
        try:
            while True:
                updates = self.get_updates()
                
                for update in updates:
                    self.last_update_id = update.get('update_id')
                    
                    if 'message' in update:
                        message = update['message']
                        text = message.get('text', '')
                        
                        # Check for PDF attachment
                        if 'document' in message and message['document']['mime_type'] == 'application/pdf':
                            file_id = message['document']['file_id']
                            print(f"[PDF] Downloading PDF...")
                            pdf_path = self.download_pdf(file_id)
                            if pdf_path:
                                text = self.extract_text_from_pdf(pdf_path)
                                if text.strip():
                                    print(f"[PDF] Extracted: {text[:50]}...")
                                else:
                                    self.send_error("❌ PDF is scanned image - can't extract text.\n\nReply with:\nName: [Borrower]\nLoan Amount: $XXX\nProperty: [Address]\nStage: pre-approval")
                                    continue
                        
                        # Process text
                        if text.strip():
                            lead_data = self.extract_lead_data(text)
                            if self.validate_lead_data(lead_data):
                                self.insert_lead_to_crm(lead_data)
                            else:
                                self.send_error("❌ Error: Please provide at least a name or email.\n\nFormat:\nName: John Smith\nLoan Amount: $450000\nProperty: 123 Main St, Boston MA\nStage: pre-approval\nItems Needed: paystubs, tax returns")
                
                if not updates:
                    time.sleep(1)
        except KeyboardInterrupt:
            print("\n\nBot stopped")

def test_bot(token):
    """Test bot token"""
    try:
        url = f"https://api.telegram.org/bot{token}/getMe"
        response = urllib.request.urlopen(url)
        data = json.loads(response.read())
        
        if data.get('ok'):
            print(f"[OK] Bot verified: @{data['result'].get('username')}")
            return True
        else:
            print(f"[ERROR] Invalid token")
            return False
    except Exception as e:
        print(f"[ERROR] {e}")
        return False

if __name__ == "__main__":
    import sys
    token = sys.argv[1] if len(sys.argv) > 1 else BOT_TOKEN
    
    print("Testing bot token...")
    if not test_bot(token):
        exit(1)
    
    bot = TelegramCRMBot()
    bot.run_polling()
