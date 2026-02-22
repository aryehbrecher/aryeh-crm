#!/usr/bin/env python3
"""
Email to CRM Parser - Gmail Version
- Searches Gmail for lead emails
- Extracts lead data (name, email, phone, loan amount, property address)
- Auto-inserts into CRM database
- PDF extraction from email attachments for fallback parsing
- Detects missing data and queues requests via Telegram bot
"""

import urllib.request
import urllib.error
import json
import sqlite3
import re
import sys
import ssl
import base64
import io
from pathlib import Path
from datetime import datetime, timedelta

# Import missing data detector
try:
    from missing_data_detector import identify_missing_fields, format_missing_message
    MISSING_DATA_DETECTOR_AVAILABLE = True
except ImportError:
    MISSING_DATA_DETECTOR_AVAILABLE = False
    print("WARNING: missing_data_detector not available. Missing data detection disabled.")

try:
    import PyPDF2
    PDF_EXTRACTION_AVAILABLE = True
except ImportError:
    try:
        import pdfplumber
        PDF_EXTRACTION_AVAILABLE = True
    except ImportError:
        PDF_EXTRACTION_AVAILABLE = False
        print("WARNING: PyPDF2 or pdfplumber not installed. PDF extraction disabled.")

DB_PATH = Path(__file__).parent / 'crm_data.db'
MATON_API_KEY = "Bfb8xuZmZ4vpiswuh5PEJbS7GEyGyjTiUkdzZfzq7PUSFJiEE3gOW2Cb97TtY6WdPocXuMcMYN2xbhrfuJAWLP1oU3wAUnTj9dE"

ssl_context = ssl.create_default_context()
ssl_context.check_hostname = False
ssl_context.verify_mode = ssl.CERT_NONE

def search_gmail_emails(query="subject:lead OR subject:inquiry", max_results=10):
    """Search Gmail for emails matching the query."""
    try:
        print(f"Searching Gmail for: {query}")
        
        # API Gateway endpoint for Gmail search
        encoded_query = query.replace(' ', '%20').replace(':', '%3A')
        url = f"https://gateway.maton.ai/google-mail/gmail/v1/users/me/messages?q={encoded_query}&maxResults={max_results}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        result = json.loads(response.read())
        
        messages = result.get('messages', [])
        print(f"Found {len(messages)} messages")
        return messages
        
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code}")
        print(e.read().decode())
        return []
    except Exception as e:
        print(f"Error searching Gmail: {e}")
        import traceback
        traceback.print_exc()
        return []

def get_gmail_message(message_id):
    """Get full Gmail message details."""
    try:
        url = f"https://gateway.maton.ai/google-mail/gmail/v1/users/me/messages/{message_id}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        message = json.loads(response.read())
        return message
        
    except Exception as e:
        print(f"Error fetching Gmail message: {e}")
        return None

def extract_nested_parts(part, depth=0):
    """Recursively extract text from nested message parts."""
    text = ""
    mime_type = part.get('mimeType', '')
    
    # Handle text/plain and text/html
    if mime_type in ['text/plain', 'text/html']:
        body_data = part.get('body', {}).get('data')
        if body_data:
            try:
                text += base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
            except:
                pass
    
    # Recursively handle nested parts (for forwarded messages)
    nested_parts = part.get('parts', [])
    if nested_parts:
        for nested_part in nested_parts:
            text += extract_nested_parts(nested_part, depth + 1)
    
    return text

def decode_gmail_body(message):
    """Extract and decode Gmail message body, including attachments and deeply nested forwarded messages."""
    try:
        payload = message.get('payload', {})
        parts = payload.get('parts', [])
        body_text = ""
        attachment_text = ""
        message_id = message.get('id', '')
        
        # If no parts, try main body
        if not parts:
            body_data = payload.get('body', {}).get('data')
            if body_data:
                try:
                    body_text = base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
                except:
                    pass
        else:
            # Process all parts recursively
            for part in parts:
                mime_type = part.get('mimeType', '')
                
                # Recursively extract from nested parts
                if part.get('parts'):
                    body_text += extract_nested_parts(part)
                
                # Handle text directly in this part
                elif mime_type in ['text/plain', 'text/html']:
                    body_data = part.get('body', {}).get('data')
                    if body_data:
                        try:
                            text = base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
                            body_text += text + "\n"
                        except:
                            pass
                
                # Handle nested forwarded messages (message/rfc822)
                elif mime_type == 'message/rfc822':
                    nested_body = part.get('body', {}).get('data')
                    if nested_body:
                        try:
                            nested_text = base64.urlsafe_b64decode(nested_body + '==').decode('utf-8', errors='ignore')
                            body_text += "\n--- FORWARDED MESSAGE ---\n" + nested_text + "\n"
                        except:
                            pass
                
                # Handle PDF attachments - extract text directly
                elif mime_type == 'application/pdf':
                    filename = part.get('filename', 'document.pdf')
                    attachment_id = part.get('body', {}).get('attachmentId')
                    
                    if attachment_id and message_id:
                        print(f"    [Extracting PDF: {filename}]")
                        pdf_bytes = get_gmail_attachment(message_id, attachment_id)
                        if pdf_bytes:
                            pdf_text = extract_text_from_pdf(pdf_bytes)
                            if pdf_text:
                                attachment_text += f"\n--- PDF CONTENT: {filename} ---\n{pdf_text}\n"
                            else:
                                attachment_text += f"\n[PDF Attachment: {filename} - extraction failed]\n"
                        else:
                            attachment_text += f"\n[PDF Attachment: {filename} - download failed]\n"
                    else:
                        attachment_text += f"\n[PDF Attachment: {filename} - no attachmentId]\n"
                
                # Handle other attachments
                elif mime_type.startswith('application/') or mime_type.startswith('image/'):
                    filename = part.get('filename', 'attachment')
                    if filename and (filename.lower().endswith('.txt') or 
                                   filename.lower().endswith('.doc') or
                                   filename.lower().endswith('.docx')):
                        attachment_text += f"\n[Attachment: {filename}]\n"
        
        # Combine body and attachment info
        full_text = body_text.strip() + attachment_text
        
        # If still empty, try to extract from subject or headers
        if not full_text.strip():
            subject = extract_header(message, 'Subject') or ''
            full_text = subject
        
        return full_text
    except Exception as e:
        print(f"Error decoding body: {e}")
        import traceback
        traceback.print_exc()
        return ""

def extract_header(message, header_name):
    """Extract a specific header from Gmail message."""
    headers = message.get('payload', {}).get('headers', [])
    for header in headers:
        if header.get('name').lower() == header_name.lower():
            return header.get('value')
    return None

def get_gmail_attachment(message_id, attachment_id):
    """Download and return attachment data from Gmail."""
    try:
        url = f"https://gateway.maton.ai/google-mail/gmail/v1/users/me/messages/{message_id}/attachments/{attachment_id}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        attachment = json.loads(response.read())
        
        # Attachment data is base64 encoded
        data = attachment.get('data', '')
        if data:
            return base64.urlsafe_b64decode(data + '==')
        return None
        
    except Exception as e:
        print(f"Error fetching attachment: {e}")
        return None

def extract_text_from_pdf(pdf_bytes):
    """Extract text from PDF bytes using available library."""
    if not pdf_bytes or not PDF_EXTRACTION_AVAILABLE:
        return ""
    
    try:
        # Try PyPDF2 first
        try:
            import PyPDF2
            pdf_file = io.BytesIO(pdf_bytes)
            pdf_reader = PyPDF2.PdfReader(pdf_file)
            text = ""
            for page in pdf_reader.pages:
                text += page.extract_text() + "\n"
            return text.strip()
        except ImportError:
            pass
        
        # Fallback to pdfplumber
        try:
            import pdfplumber
            with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
                text = ""
                for page in pdf.pages:
                    text += page.extract_text() + "\n"
                return text.strip()
        except ImportError:
            pass
            
    except Exception as e:
        print(f"Error extracting PDF text: {e}")
    
    return ""

def extract_lead_data(email_body, message):
    """Extract lead information from email body, including PDF content if available."""
    
    data = {
        'name': None,
        'email': None,
        'phone': None,
        'loan_amount': None,
        'property_address': None,
        'property_city': None,
        'property_state': None,
        'pre_approval_status': None,
        'source': 'Gmail',
    }
    
    # Use email body with PDF content if available
    body_lower = email_body.lower()
    
    # Extract sender email
    from_header = extract_header(message, 'From')
    if from_header:
        email_match = re.search(r'[\w\.-]+@[\w\.-]+\.\w+', from_header)
        if email_match:
            data['email'] = email_match.group()
    
    # Extract phone number (multiple formats: 123-456-7890, (123) 456-7890, 1234567890)
    phone_match = re.search(r'(\(?[\d]{3}\)?[-.\s]?[\d]{3}[-.\s]?[\d]{4})', email_body)
    if phone_match:
        data['phone'] = phone_match.group(1)
    
    # Extract loan amount (look for currency or specific patterns)
    amount_patterns = [
        r'[\$]?([\d]{1,3}(?:[,]?[\d]{3})*(?:\.\d{2})?)\s*(?:dollars?|loan amount|price|cost)',
        r'loan[:\s]+\$?([\d]{1,3}(?:[,]?[\d]{3})*(?:\.\d{2})?)',
        r'amount[:\s]+\$?([\d]{1,3}(?:[,]?[\d]{3})*(?:\.\d{2})?)',
        r'\$?([\d]{1,3}(?:[,]?[\d]{3})*000)\b',  # Likely amounts in thousands
    ]
    
    for pattern in amount_patterns:
        amount_match = re.search(pattern, email_body, re.IGNORECASE)
        if amount_match:
            try:
                amount_str = amount_match.group(1).replace(',', '').split('.')[0]
                data['loan_amount'] = int(amount_str)
                break
            except:
                pass
    
    # Extract name from subject or body
    subject = extract_header(message, 'Subject') or ''
    combined = subject + ' ' + email_body
    
    name_patterns = [
        r'(?:from|name|contact|inquiry from|lead from|borrower)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
        r'Hi\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
        r'^([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s',
        r'(?:applicant|client)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
    ]
    
    for pattern in name_patterns:
        name_match = re.search(pattern, combined, re.IGNORECASE)
        if name_match:
            data['name'] = name_match.group(1)
            break
    
    # Extract property address
    address_match = re.search(r'(\d+\s+[A-Z][a-z\s]+(?:st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road|ln|lane|ct|court))', email_body, re.IGNORECASE)
    if address_match:
        data['property_address'] = address_match.group(1)
    
    # Extract state (US states)
    state_match = re.search(r'(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b', email_body, re.IGNORECASE)
    if state_match:
        data['property_state'] = state_match.group(1).upper()
    
    # Extract pre-approval status from PDF content if present
    if 'pre-approval' in body_lower or 'preapproval' in body_lower or 'pre approval' in body_lower:
        if 'approved' in body_lower or 'approved' in body_lower:
            data['pre_approval_status'] = 'approved'
        elif 'pending' in body_lower:
            data['pre_approval_status'] = 'pending'
        elif 'denied' in body_lower or 'rejected' in body_lower:
            data['pre_approval_status'] = 'denied'
        else:
            data['pre_approval_status'] = 'inquired'
    
    return data

def queue_missing_data_request(lead_id, lead_name, missing_fields):
    """
    Queue a missing data request to be sent via Telegram bot.
    
    Args:
        lead_id (int): Lead ID
        lead_name (str): Lead name
        missing_fields (list): List of missing field names
    """
    try:
        # Store request in a file-based queue
        queue_file = Path(__file__).parent / 'missing_data_queue.json'
        
        queue = []
        if queue_file.exists():
            try:
                with open(queue_file, 'r') as f:
                    queue = json.load(f)
            except:
                queue = []
        
        # Add new request
        queue.append({
            'lead_id': lead_id,
            'lead_name': lead_name,
            'missing_fields': missing_fields,
            'created_at': datetime.now().isoformat(),
            'sent': False,
        })
        
        # Save queue
        with open(queue_file, 'w') as f:
            json.dump(queue, f, indent=2)
        
        print(f"  [QUEUE] Missing data request for {lead_name}: {', '.join(missing_fields)}")
        
    except Exception as e:
        print(f"  ERROR queuing missing data request: {e}")


def insert_lead_to_crm(lead_data):
    """Insert lead into CRM database and detect missing data."""
    try:
        # Only insert if we have at least a name or email
        if not (lead_data.get('name') or lead_data.get('email')):
            print("Skipping: No name or email found")
            return False
        
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Build notes from pre-approval status if available
        notes = ""
        if lead_data.get('pre_approval_status'):
            notes = f"Pre-approval status: {lead_data['pre_approval_status']}"
        
        # Insert lead
        cursor.execute('''
            INSERT INTO leads (
                name, phone, email, source, status, 
                loan_amount, property_address, property_city, property_state, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            lead_data['name'],
            lead_data['phone'],
            lead_data['email'],
            lead_data['source'],
            'new',
            lead_data['loan_amount'],
            lead_data['property_address'],
            lead_data['property_city'],
            lead_data['property_state'],
            notes if notes else None
        ))
        
        conn.commit()
        lead_id = cursor.lastrowid
        conn.close()
        
        print(f"  OK - Lead inserted (ID: {lead_id}): {lead_data['name']} ({lead_data['email']})")
        
        # Check for missing data and queue request if needed
        if MISSING_DATA_DETECTOR_AVAILABLE:
            missing_info = identify_missing_fields(lead_data)
            if missing_info.get('has_critical_missing'):
                missing_fields = missing_info.get('missing', [])
                queue_missing_data_request(lead_id, lead_data.get('name', 'Unknown'), missing_fields)
        
        return True
        
    except Exception as e:
        print(f"  ERROR inserting lead: {e}")
        return False

def get_missing_data_requests():
    """
    Get all pending missing data requests from queue.
    
    Returns:
        list: List of pending requests
    """
    try:
        queue_file = Path(__file__).parent / 'missing_data_queue.json'
        
        if queue_file.exists():
            with open(queue_file, 'r') as f:
                queue = json.load(f)
                return [r for r in queue if not r.get('sent', False)]
        
        return []
        
    except Exception as e:
        print(f"ERROR reading missing data queue: {e}")
        return []


def mark_request_sent(lead_id):
    """
    Mark a missing data request as sent.
    
    Args:
        lead_id (int): Lead ID
    """
    try:
        queue_file = Path(__file__).parent / 'missing_data_queue.json'
        
        if queue_file.exists():
            with open(queue_file, 'r') as f:
                queue = json.load(f)
            
            for req in queue:
                if req.get('lead_id') == lead_id:
                    req['sent'] = True
                    req['sent_at'] = datetime.now().isoformat()
            
            with open(queue_file, 'w') as f:
                json.dump(queue, f, indent=2)
                
    except Exception as e:
        print(f"ERROR marking request as sent: {e}")


def main():
    """Main parser function."""
    print("\n" + "="*70)
    print("EMAIL TO CRM PARSER - Gmail")
    print("="*70)
    
    # Search for lead emails
    query = "subject:(lead OR inquiry OR mortgage OR preapproval)"
    messages = search_gmail_emails(query=query, max_results=20)
    
    if not messages:
        print("No emails found")
        return
    
    parsed_count = 0
    inserted_count = 0
    
    for msg in messages:
        message_id = msg.get('id')
        
        # Get full message
        full_msg = get_gmail_message(message_id)
        if not full_msg:
            continue
        
        subject = extract_header(full_msg, 'Subject') or '[No Subject]'
        from_addr = extract_header(full_msg, 'From') or '[Unknown]'
        
        print(f"\n[{parsed_count + 1}] {subject}")
        print(f"    From: {from_addr}")
        
        # Get body (including PDF extraction)
        body_text = decode_gmail_body(full_msg)
        
        # Extract lead data
        lead_data = extract_lead_data(body_text, full_msg)
        parsed_count += 1
        
        # Display extracted data
        details = []
        if lead_data['name']:
            details.append(f"Name: {lead_data['name']}")
        if lead_data['phone']:
            details.append(f"Phone: {lead_data['phone']}")
        if lead_data['loan_amount']:
            details.append(f"Amount: ${lead_data['loan_amount']:,}")
        if lead_data['property_address']:
            details.append(f"Property: {lead_data['property_address']}")
        if lead_data['property_state']:
            details.append(f"State: {lead_data['property_state']}")
        if lead_data['pre_approval_status']:
            details.append(f"PreApp: {lead_data['pre_approval_status']}")
        
        print(f"    " + " | ".join(details) if details else "    [No lead data extracted]")
        
        # Insert into CRM
        if insert_lead_to_crm(lead_data):
            inserted_count += 1
    
    print("\n" + "="*70)
    print(f"SUMMARY: Parsed {parsed_count}, Inserted {inserted_count}")
    print("="*70 + "\n")

if __name__ == "__main__":
    main()
