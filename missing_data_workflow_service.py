#!/usr/bin/env python3
"""
Missing Data Workflow Service
- Monitors the missing data request queue from email parser
- Sends formatted requests to Aryeh via Telegram bot
- Listens for replies
- Updates database with parsed responses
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
import sys

from missing_data_bot import MissingDataBot
from email_to_crm_parser_gmail import (
    get_missing_data_requests,
    mark_request_sent,
)

DB_PATH = Path(__file__).parent / 'crm_data.db'
QUEUE_FILE = Path(__file__).parent / 'missing_data_queue.json'


class MissingDataWorkflowService:
    """Service to orchestrate missing data request workflow"""
    
    def __init__(self, bot_token, aryeh_chat_id):
        """
        Initialize the workflow service.
        
        Args:
            bot_token (str): Telegram bot token
            aryeh_chat_id (str): Aryeh's chat ID
        """
        self.bot_token = bot_token
        self.aryeh_chat_id = aryeh_chat_id
        self.bot = MissingDataBot(bot_token, aryeh_chat_id)
        self.processed_leads = set()
    
    def process_queue(self):
        """Process pending missing data requests and send them."""
        requests = get_missing_data_requests()
        
        for req in requests:
            if not req.get('sent'):
                lead_id = req.get('lead_id')
                lead_name = req.get('lead_name')
                missing_fields = req.get('missing_fields', [])
                
                # Send request via bot
                if self.bot.send_missing_data_request(lead_id, lead_name, missing_fields):
                    mark_request_sent(lead_id)
                    self.processed_leads.add(lead_id)
                    print(f"[WORKFLOW] Request sent for {lead_name}")
                else:
                    print(f"[WORKFLOW] Failed to send request for {lead_name}")
    
    def listen_for_replies(self):
        """Listen for and process replies."""
        # This is handled by the bot's polling in run_polling
        pass
    
    def run(self):
        """Run the workflow service."""
        print("="*70)
        print("MISSING DATA WORKFLOW SERVICE")
        print("="*70)
        print(f"Bot token: {self.bot_token[:20]}...")
        print(f"Aryeh's chat ID: {self.aryeh_chat_id}")
        print(f"Queue file: {QUEUE_FILE}")
        print()
        
        # Verify bot is working
        try:
            api_url = f"https://api.telegram.org/bot{self.bot_token}/getMe"
            response = urllib.request.urlopen(api_url)
            data = json.loads(response.read())
            
            if data.get('ok'):
                bot_info = data.get('result', {})
                print(f"[OK] Bot verified: @{bot_info.get('username')}")
                print()
            else:
                print(f"[ERROR] Invalid bot token")
                return False
                
        except Exception as e:
            print(f"[ERROR] Cannot verify bot: {e}")
            return False
        
        print("Starting workflow service...")
        print("- Monitoring queue for new requests")
        print("- Listening for replies from Aryeh")
        print("- Processing updates\n")
        
        try:
            # Run in a loop - check queue periodically and listen for replies
            check_interval = 5  # Check queue every 5 seconds
            last_check = 0
            
            while True:
                current_time = time.time()
                
                # Check queue periodically
                if current_time - last_check >= check_interval:
                    self.process_queue()
                    last_check = current_time
                
                # Get updates from Telegram (with timeout to avoid blocking)
                try:
                    updates = self.bot.get_updates()
                    
                    for update in updates:
                        self.bot.last_update_id = update.get('update_id')
                        
                        if 'message' in update:
                            message = update['message']
                            
                            # Check if this is a reply to another message
                            reply_to = message.get('reply_to_message')
                            if reply_to:
                                self.bot.handle_reply_message(message, reply_to)
                
                except Exception as e:
                    print(f"[ERROR] Processing updates: {e}")
                
                # Small sleep to avoid CPU spinning
                time.sleep(0.5)
                
        except KeyboardInterrupt:
            print("\n\nWorkflow service stopped by user")
            return True
        except Exception as e:
            print(f"[ERROR] Workflow service error: {e}")
            import traceback
            traceback.print_exc()
            return False


def main():
    """Main entry point."""
    if len(sys.argv) < 3:
        print("Usage: python missing_data_workflow_service.py <BOT_TOKEN> <ARYEH_CHAT_ID>")
        print("\nExample:")
        print("  python missing_data_workflow_service.py 123:ABC 987654321")
        print("\nThis service:")
        print("  1. Monitors missing_data_queue.json for new requests")
        print("  2. Sends requests to Aryeh via Telegram")
        print("  3. Listens for replies")
        print("  4. Parses phone/referral data from replies")
        print("  5. Updates the CRM database")
        print("  6. Sends confirmation messages")
        sys.exit(1)
    
    bot_token = sys.argv[1]
    aryeh_chat_id = sys.argv[2]
    
    service = MissingDataWorkflowService(bot_token, aryeh_chat_id)
    service.run()


if __name__ == "__main__":
    main()
