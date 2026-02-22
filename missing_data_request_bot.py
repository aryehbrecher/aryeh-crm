#!/usr/bin/env python3
"""
Missing Data Request Bot
- Sends requests for missing CRM data
- Listens for replies from Aryeh
- Updates CRM database with received data
"""

import json
import sqlite3
import re
from pathlib import Path
import urllib.request
import urllib.error
import time

BOT_TOKEN = "8582630214:AAH4i8Hefy6-A-8deiFrwmoCUAVMV1lithQ"
CHAT_ID = "8464839233"
DB_PATH = Path(__file__).parent / 'crm_data.db'
API_URL = f"https://api.telegram.org/bot{BOT_TOKEN}"

class MissingDataBot:
    def __init__(self):
        self.last_update_id = 0
    
    def send_request(self, lead_name, missing_fields):
        """Send missing data request to Aryeh"""
        try:
            fields_str = ", ".join(missing_fields)
            message = f"❓ **MISSING FOR {lead_name}:**\n{fields_str}\n\nReply with the data."
            
            url = f"{API_URL}/sendMessage"
            data = json.dumps({
                'chat_id': CHAT_ID,
                'text': message,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
            response = urllib.request.urlopen(req)
            return True
        except Exception as e:
            print(f"Error sending request: {e}")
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
    
    def parse_reply(self, text):
        """Parse phone and referral source from reply"""
        data = {'phone': None, 'referral_source': None}
        
        # Look for phone number (7 or 10 digits)
        phone_match = re.search(r'(\d{3}[-.\s]?\d{3}[-.\s]?\d{4}|\d{7,10})', text)
        if phone_match:
            data['phone'] = phone_match.group(1)
        
        # Look for referral source (after "referral" keyword or comma-separated)
        lines = text.split('\n')
        for line in lines:
            if 'referral' in line.lower():
                parts = line.split(':', 1)
                if len(parts) > 1:
                    data['referral_source'] = parts[1].strip()
            elif ',' in line and not phone_match:
                parts = line.split(',')
                if len(parts) > 1:
                    data['referral_source'] = parts[1].strip()
        
        return data
    
    def update_crm(self, lead_id, phone, referral_source):
        """Update CRM with provided data"""
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            
            if phone:
                cursor.execute('UPDATE leads SET phone=? WHERE id=?', (phone, lead_id))
            if referral_source:
                cursor.execute('UPDATE leads SET source=? WHERE id=?', (referral_source, lead_id))
            
            conn.commit()
            conn.close()
            return True
        except Exception as e:
            print(f"Error updating CRM: {e}")
            return False
    
    def send_confirmation(self, lead_name):
        """Send confirmation to Aryeh"""
        try:
            message = f"✅ Updated {lead_name}"
            url = f"{API_URL}/sendMessage"
            data = json.dumps({
                'chat_id': CHAT_ID,
                'text': message,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
            response = urllib.request.urlopen(req)
            return True
        except Exception as e:
            print(f"Error sending confirmation: {e}")
            return False
    
    def run_polling(self):
        """Run bot in polling mode"""
        print("="*70)
        print("MISSING DATA REQUEST BOT")
        print("="*70)
        print(f"Bot started. Listening for replies...\n")
        
        try:
            while True:
                updates = self.get_updates()
                
                for update in updates:
                    self.last_update_id = update.get('update_id')
                    
                    if 'message' in update:
                        message = update['message']
                        text = message.get('text', '')
                        
                        # Send acknowledgment
                        ack_msg = f"[OK] Message received: {text[:50]}"
                        self.send_confirmation(ack_msg)
                        
                        # Parse the reply
                        data = self.parse_reply(text)
                        
                        if data['phone'] or data['referral_source']:
                            print(f"[MSG] Got phone: {data['phone']}, referral: {data['referral_source']}")
                
                if not updates:
                    time.sleep(1)
        except KeyboardInterrupt:
            print("\n\nBot stopped")

def test_bot():
    """Test bot token"""
    try:
        url = f"{API_URL}/getMe"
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
    print("Testing bot token...")
    if not test_bot():
        exit(1)
    
    bot = MissingDataBot()
    bot.run_polling()
