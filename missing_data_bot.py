#!/usr/bin/env python3
"""
Missing Data Request Bot
- Receives missing field requests from email parser
- Sends formatted messages to Aryeh via Telegram
- Listens for replies and parses extracted data
- Updates CRM database with missing information
- Confirms successful updates
"""

import json
import sqlite3
import re
from pathlib import Path
from datetime import datetime
import urllib.request
import urllib.error
import time
import threading

DB_PATH = Path(__file__).parent / 'crm_data.db'

class MissingDataBot:
    """Telegram bot for requesting missing CRM data"""
    
    def __init__(self, bot_token, aryeh_chat_id=None):
        """
        Initialize bot with token and Aryeh's chat ID.
        
        Args:
            bot_token (str): Telegram bot token
            aryeh_chat_id (str): Aryeh's Telegram chat ID (for direct messages)
        """
        self.bot_token = bot_token
        self.api_url = f"https://api.telegram.org/bot{bot_token}"
        self.aryeh_chat_id = aryeh_chat_id
        self.last_update_id = 0
        self.pending_requests = {}  # Track requests waiting for replies
        
    def send_missing_data_request(self, lead_id, lead_name, missing_fields):
        """
        Send a request for missing data to Aryeh.
        
        Args:
            lead_id (int): Lead ID in database
            lead_name (str): Lead name
            missing_fields (list): List of missing field names
        
        Returns:
            bool: True if message sent successfully
        """
        if not self.aryeh_chat_id:
            print(f"ERROR: Aryeh's chat ID not configured")
            return False
        
        # Format field names
        field_labels = {
            'name': 'Name',
            'email': 'Email',
            'phone': 'Phone',
            'referral_source': 'Referral Source',
            'property_address': 'Property Address',
        }
        
        formatted_fields = [field_labels.get(f, f.title()) for f in missing_fields]
        fields_text = ', '.join(formatted_fields)
        
        message = f"🔔 MISSING FOR [{lead_name}]: {fields_text}\n\nReply format:\nphone: 555-1234\nreferral: John's Referral\n\nOr: 555-1234, John's Referral"
        
        try:
            url = f"{self.api_url}/sendMessage"
            data = json.dumps({
                'chat_id': self.aryeh_chat_id,
                'text': message,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(
                url,
                data=data,
                headers={'Content-Type': 'application/json'}
            )
            response = urllib.request.urlopen(req)
            result = json.loads(response.read())
            
            if result.get('ok'):
                message_id = result.get('result', {}).get('message_id')
                
                # Store request info for tracking
                self.pending_requests[message_id] = {
                    'lead_id': lead_id,
                    'lead_name': lead_name,
                    'missing_fields': missing_fields,
                    'sent_at': datetime.now().isoformat(),
                }
                
                print(f"[SENT] Missing data request for {lead_name} (ID: {lead_id})")
                return True
            else:
                print(f"ERROR sending message: {result.get('description')}")
                return False
                
        except Exception as e:
            print(f"ERROR sending message: {e}")
            return False
    
    def parse_reply_message(self, text):
        """
        Parse reply message to extract phone and referral source.
        
        Supports formats:
        - "phone: 555-1234\nreferral: John's Referral"
        - "555-1234, John's Referral"
        - "phone: 555-1234, referral_source: John's Referral"
        
        Args:
            text (str): Reply message text
        
        Returns:
            dict: {"phone": "...", "referral_source": "..."}
        """
        data = {
            'phone': None,
            'referral_source': None,
        }
        
        # Extract phone number - try 10-digit first, then 7-digit format
        # Try 10-digit format: (555) 123-4567, 555-123-4567, etc.
        phone_patterns = [
            r'(\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4})',  # 10-digit
            r'(\d{3}[\s.\-]?\d{4})',  # 7-digit
        ]
        
        for pattern in phone_patterns:
            phone_match = re.search(pattern, text)
            if phone_match:
                data['phone'] = phone_match.group(1).strip()
                break
        
        # Extract referral source - look for common patterns
        referral_patterns = [
            r'referral(?:_source)?[\s:]+([^\n,]+)',  # "referral: xxx" or "referral_source: xxx"
            r'source[\s:]+([^\n,]+)',  # "source: xxx"
            r'referred?\s+by\s+([^\n,]+)',  # "referred by xxx" or "refer by xxx"
            r',\s+([^,\n]+?)(?:\n|$)',  # After comma at end of line: ", xxx"
        ]
        
        for pattern in referral_patterns:
            match = re.search(pattern, text, re.IGNORECASE | re.MULTILINE)
            if match:
                referral = match.group(1).strip()
                # Skip if it's just a phone number
                if referral and not re.match(r'^[\d\s.\-()]+$', referral):
                    data['referral_source'] = referral
                    break
        
        return data
    
    def update_lead_from_telegram(self, lead_id, phone=None, referral_source=None):
        """
        Update lead record in database with parsed data.
        
        Args:
            lead_id (int): Lead ID to update
            phone (str): Phone number
            referral_source (str): Referral source
        
        Returns:
            bool: True if update successful
        """
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            
            # Get current lead data
            cursor.execute('SELECT * FROM leads WHERE id = ?', (lead_id,))
            columns = [description[0] for description in cursor.description]
            lead = dict(zip(columns, cursor.fetchone()))
            
            if not lead:
                print(f"ERROR: Lead {lead_id} not found")
                return False
            
            # Track what was updated
            updates = []
            
            # Update phone if provided
            if phone and not lead.get('phone'):
                cursor.execute('UPDATE leads SET phone = ? WHERE id = ?', (phone, lead_id))
                updates.append(f"phone added")
            
            # Update referral_source in notes if provided
            if referral_source:
                current_notes = lead.get('notes', '') or ''
                
                # Check if referral already mentioned in notes
                if 'referral' not in current_notes.lower():
                    if current_notes:
                        new_notes = f"{current_notes} | Referral: {referral_source}"
                    else:
                        new_notes = f"Referral: {referral_source}"
                    
                    cursor.execute('UPDATE leads SET notes = ? WHERE id = ?', (new_notes, lead_id))
                    updates.append(f"referral_source added")
            
            # Update timestamp
            cursor.execute('UPDATE leads SET updated_at = ? WHERE id = ?', 
                         (datetime.now().isoformat(), lead_id))
            
            conn.commit()
            conn.close()
            
            if updates:
                print(f"[DB] Lead #{lead_id} updated: {', '.join(updates)}")
                return True
            else:
                print(f"[DB] No new data to update for Lead #{lead_id}")
                return False
                
        except Exception as e:
            print(f"ERROR updating lead: {e}")
            import traceback
            traceback.print_exc()
            return False
    
    def send_confirmation(self, chat_id, lead_name):
        """
        Send confirmation message after successful update.
        
        Args:
            chat_id (str): Telegram chat ID to send to
            lead_name (str): Name of updated lead
        
        Returns:
            bool: True if sent successfully
        """
        message = f"✓ Updated [{lead_name}]"
        
        try:
            url = f"{self.api_url}/sendMessage"
            data = json.dumps({
                'chat_id': chat_id,
                'text': message,
                'parse_mode': 'Markdown'
            }).encode('utf-8')
            
            req = urllib.request.Request(
                url,
                data=data,
                headers={'Content-Type': 'application/json'}
            )
            response = urllib.request.urlopen(req)
            result = json.loads(response.read())
            
            return result.get('ok', False)
            
        except Exception as e:
            print(f"ERROR sending confirmation: {e}")
            return False
    
    def get_updates(self):
        """Fetch new messages from Telegram"""
        try:
            url = f"{self.api_url}/getUpdates?offset={self.last_update_id + 1}&timeout=30"
            response = urllib.request.urlopen(url)
            data = json.loads(response.read())
            return data.get('result', [])
        except Exception as e:
            print(f"Error fetching updates: {e}")
            return []
    
    def handle_reply_message(self, message, reply_to_message):
        """
        Handle reply to a missing data request.
        
        Args:
            message (dict): The reply message
            reply_to_message (dict): The original message being replied to
        """
        chat_id = message.get('chat', {}).get('id')
        text = message.get('text', '')
        
        # The message that was replied to
        original_message_id = reply_to_message.get('message_id')
        
        # Look up which lead this was for
        request_info = self.pending_requests.get(original_message_id)
        if not request_info:
            return
        
        lead_id = request_info['lead_id']
        lead_name = request_info['lead_name']
        
        print(f"\n[REPLY] For {lead_name}: {text}")
        
        # Parse the reply
        parsed = self.parse_reply_message(text)
        phone = parsed.get('phone')
        referral_source = parsed.get('referral_source')
        
        # Update database
        if phone or referral_source:
            if self.update_lead_from_telegram(lead_id, phone, referral_source):
                self.send_confirmation(chat_id, lead_name)
                # Remove from pending
                del self.pending_requests[original_message_id]
            else:
                print(f"ERROR: Failed to update lead {lead_id}")
        else:
            print(f"ERROR: Could not parse phone or referral from reply")
    
    def run_polling(self):
        """Run bot in polling mode to listen for messages"""
        print("="*70)
        print("MISSING DATA BOT - POLLING MODE")
        print("="*70)
        print(f"Bot started. Listening for missing data requests...")
        print(f"Aryeh's chat ID: {self.aryeh_chat_id}\n")
        
        try:
            while True:
                updates = self.get_updates()
                
                for update in updates:
                    self.last_update_id = update.get('update_id')
                    
                    if 'message' in update:
                        message = update['message']
                        
                        # Check if this is a reply to another message
                        reply_to = message.get('reply_to_message')
                        if reply_to:
                            self.handle_reply_message(message, reply_to)
                
                if not updates:
                    time.sleep(1)
                    
        except KeyboardInterrupt:
            print("\n\nBot stopped by user")
        except Exception as e:
            print(f"Error in main loop: {e}")
            import traceback
            traceback.print_exc()


def test_bot_setup(bot_token):
    """Test if bot token is valid"""
    try:
        api_url = f"https://api.telegram.org/bot{bot_token}/getMe"
        response = urllib.request.urlopen(api_url)
        data = json.loads(response.read())
        
        if data.get('ok'):
            bot_info = data.get('result', {})
            print(f"[OK] Bot verified!")
            print(f"  Bot name: @{bot_info.get('username')}")
            print(f"  Bot ID: {bot_info.get('id')}")
            return True
        else:
            print(f"[ERROR] Invalid bot token: {data.get('description')}")
            return False
            
    except Exception as e:
        print(f"[ERROR] Error verifying bot: {e}")
        return False


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("Usage: python missing_data_bot.py <BOT_TOKEN> [ARYEH_CHAT_ID]")
        print("\nExample:")
        print("  python missing_data_bot.py YOUR_BOT_TOKEN 123456789")
        sys.exit(1)
    
    bot_token = sys.argv[1]
    aryeh_chat_id = sys.argv[2] if len(sys.argv) > 2 else None
    
    # Test bot token
    print("Testing bot token...")
    if not test_bot_setup(bot_token):
        sys.exit(1)
    
    # Create and run bot
    bot = MissingDataBot(bot_token, aryeh_chat_id)
    bot.run_polling()
