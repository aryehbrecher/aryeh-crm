#!/usr/bin/env python3
"""
System Updates Bot
- Receives system update messages from automation
- Forwards them to Aryeh
- Keeps system messages out of main chat
"""

import json
import urllib.request
import urllib.error
import time
from datetime import datetime

BOT_TOKEN = "7993450154:AAHa5LJNqmBSWPas4iXqg0hHFh8cGWJa_dY"
CHAT_ID = "8464839233"  # Aryeh's chat ID
API_URL = f"https://api.telegram.org/bot{BOT_TOKEN}"

def send_message(text):
    """Send message to Aryeh"""
    try:
        url = f"{API_URL}/sendMessage"
        data = json.dumps({
            'chat_id': CHAT_ID,
            'text': text,
            'parse_mode': 'Markdown'
        }).encode('utf-8')
        
        req = urllib.request.Request(
            url,
            data=data,
            headers={'Content-Type': 'application/json'}
        )
        response = urllib.request.urlopen(req)
        return True
    except Exception as e:
        print(f"Error sending message: {e}")
        return False

def test_bot():
    """Test if bot is working"""
    try:
        url = f"{API_URL}/getMe"
        response = urllib.request.urlopen(url)
        data = json.loads(response.read())
        
        if data.get('ok'):
            bot_info = data.get('result', {})
            print(f"[OK] Bot verified!")
            print(f"  Bot: @{bot_info.get('username')}")
            print(f"  ID: {bot_info.get('id')}")
            return True
        else:
            print(f"[ERROR] Invalid token")
            return False
    except Exception as e:
        print(f"[ERROR] {e}")
        return False

def get_updates():
    """Get new messages"""
    try:
        url = f"{API_URL}/getUpdates?offset=0&timeout=30"
        response = urllib.request.urlopen(url)
        data = json.loads(response.read())
        return data.get('result', [])
    except:
        return []

def send_ack(text):
    """Send acknowledgment"""
    try:
        msg = f"[ACK] Received: {text[:50]}"
        url = f"{API_URL}/sendMessage"
        data = json.dumps({
            'chat_id': CHAT_ID,
            'text': msg,
            'parse_mode': 'Markdown'
        }).encode('utf-8')
        
        req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
        urllib.request.urlopen(req)
        return True
    except:
        return False

def main():
    """Main function"""
    print("="*70)
    print("SYSTEM UPDATES BOT")
    print("="*70)
    
    # Test bot
    print("\nTesting bot...")
    if not test_bot():
        print("Bot failed verification!")
        return
    
    print("\n[OK] Bot is ready to receive system updates")
    print(f"[OK] Sending messages to chat: {CHAT_ID}")
    print("\nWaiting for system update messages...")
    print("(This bot receives messages from the automation system)")
    
    # Keep bot running and listen for messages
    last_id = 0
    try:
        while True:
            updates = get_updates()
            for update in updates:
                last_id = update.get('update_id')
                if 'message' in update:
                    text = update['message'].get('text', '')
                    send_ack(text)
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n\nBot stopped")

if __name__ == "__main__":
    main()
