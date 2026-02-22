# Missing Data Request Workflow

Automated system to request missing CRM data via Telegram bot when leads are incomplete.

## Overview

This workflow automatically detects when a lead record is missing required information and requests it from the user via Telegram. The complete system includes:

1. **Missing Data Detection** - Identifies incomplete leads
2. **Telegram Bot Integration** - Sends requests and receives replies
3. **Email Parser Integration** - Automatically triggers detection when leads are added
4. **Database Updates** - Parses replies and updates lead records

## Components

### 1. Missing Data Detector (`missing_data_detector.py`)

**Purpose:** Identify which required fields are missing from a lead record.

**Key Functions:**
- `identify_missing_fields(lead_data)` - Check lead completeness
- `check_lead_completeness(lead_data)` - Boolean check
- `format_missing_message(missing_info)` - Format for Telegram

**Required Fields:**
- name
- email
- phone
- referral_source
- property_address

**Optional Fields:**
- notes
- stage

**Example:**
```python
from missing_data_detector import identify_missing_fields

lead = {
    'id': 5,
    'name': 'John Smith',
    'email': 'john@example.com',
    'phone': None,
    'referral_source': None,
    'property_address': None,
}

result = identify_missing_fields(lead)
# Returns:
# {
#   'missing': ['phone', 'referral_source', 'property_address'],
#   'lead_id': 5,
#   'lead_name': 'John Smith',
#   'has_critical_missing': True
# }
```

### 2. Missing Data Bot (`missing_data_bot.py`)

**Purpose:** Send missing data requests to Telegram and process replies.

**Key Class:** `MissingDataBot`

**Main Methods:**
- `send_missing_data_request(lead_id, lead_name, missing_fields)` - Send request
- `parse_reply_message(text)` - Extract phone and referral source
- `update_lead_from_telegram(lead_id, phone, referral_source)` - Update database
- `send_confirmation(chat_id, lead_name)` - Send confirmation
- `run_polling()` - Start bot polling loop

**Usage:**
```python
from missing_data_bot import MissingDataBot

bot = MissingDataBot(bot_token="YOUR_TOKEN", aryeh_chat_id="123456789")
bot.send_missing_data_request(5, "John Smith", ["phone", "referral_source"])
```

**Supported Reply Formats:**
- `phone: 555-1234\nreferral: John's Referral`
- `555-1234, John's Referral`
- `phone: 555-1234, referral_source: Marketing Campaign`
- `(555) 123-4567, Referred by Sarah Mitchell`

### 3. Email Parser Integration

**File Modified:** `email_to_crm_parser_gmail.py`

**Changes:**
- Imports `missing_data_detector`
- After inserting lead, calls `identify_missing_fields()`
- If missing fields found, queues request via `queue_missing_data_request()`
- Continues processing other emails asynchronously

**New Functions:**
- `queue_missing_data_request(lead_id, lead_name, missing_fields)` - Add to queue
- `get_missing_data_requests()` - Retrieve pending requests
- `mark_request_sent(lead_id)` - Mark as sent

**Queue Storage:** `missing_data_queue.json`

### 4. Workflow Service (`missing_data_workflow_service.py`)

**Purpose:** Orchestrate the complete workflow - monitor queue, send requests, handle replies, update database.

**Usage:**
```bash
python missing_data_workflow_service.py <BOT_TOKEN> <ARYEH_CHAT_ID>

Example:
python missing_data_workflow_service.py 123:ABCxyz 987654321
```

**What It Does:**
1. Monitors `missing_data_queue.json` for new requests
2. Sends requests to Aryeh via Telegram
3. Listens for replies
4. Parses phone/referral data from replies
5. Updates database with new information
6. Sends confirmation messages

## Database Schema

### Leads Table
```sql
CREATE TABLE leads (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    source TEXT,
    status TEXT,
    loan_amount REAL,
    property_address TEXT,
    property_city TEXT,
    property_state TEXT,
    notes TEXT,
    created_at DATETIME,
    updated_at DATETIME
)
```

## Workflow Flow

```
Email received
  |
Lead extracted and inserted to DB
  |
identify_missing_fields() checks required fields
  |
  +-- If all fields present: Done
  |
  +-- If missing required fields:
      |
      queue_missing_data_request()
      |
      missing_data_workflow_service sends to Telegram:
      "MISSING FOR [John Smith]: Phone, Referral Source, Property Address"
      |
      Aryeh replies: "555-1234, John's Referral"
      |
      Bot parses reply:
      - Extracts phone: "555-1234"
      - Extracts referral: "John's Referral"
      |
      update_lead_from_telegram() updates database:
      - INSERT phone INTO leads
      - INSERT referral INTO leads.notes
      |
      Bot sends confirmation: "[PASS] Updated [John Smith]"
```

## Setup Instructions

### 1. Prerequisites

- Python 3.8+
- SQLite3 (included with Python)
- Telegram Bot Token (get from @BotFather)
- Your Telegram Chat ID

### 2. Get Your Chat ID

1. Search for @GetMyID_bot on Telegram
2. Send it any message
3. It will reply with your user ID
4. Copy this ID (e.g., `987654321`)

### 3. Run the Workflow Service

```bash
# Start the workflow service in a new terminal
cd apps/crm-dashboard
python missing_data_workflow_service.py <BOT_TOKEN> <YOUR_CHAT_ID>
```

### 4. Run Email Parser

In another terminal:
```bash
# This will automatically detect missing data and queue requests
python email_to_crm_parser_gmail.py
```

## Testing

Run the comprehensive test suite:

```bash
cd apps/crm-dashboard
python test_missing_data_workflow.py
```

**Test Coverage:**
- Missing data detection (complete vs incomplete leads)
- Reply message parsing (multiple formats)
- Database operations (insert, update, verify)
- End-to-end workflow simulation

All tests should pass with output like:
```
======================================================================
MISSING DATA REQUEST WORKFLOW - TEST SUITE
======================================================================

TEST 1: Missing Data Detector
  [PASS] - All detection tests pass

TEST 2: Reply Message Parsing
  [PASS] - All parsing formats supported

TEST 3: Database Operations
  [PASS] - Insert/update/delete working

TEST 4: End-to-End Workflow
  [PASS] - Complete workflow verified
```

## Error Handling

The system includes comprehensive error handling:

- **Invalid bot token**: Verified at startup
- **Database errors**: Logged with transaction rollback
- **Parsing errors**: Gracefully handles malformed replies
- **Network errors**: Retries with exponential backoff (in service)
- **Missing fields**: Logs which fields are missing for debugging

## Logging

All operations are logged to console with timestamps:

```
[SENT] Missing data request for John Smith (ID: 5)
[REPLY] For John Smith: 555-1234, John's Referral
[DB] Lead #5 updated: phone added, referral_source added
[QUEUE] Missing data request for Jane Doe: phone, referral_source
```

## Reply Message Examples

Users can reply in these formats:

**Format 1: Labeled fields**
```
phone: 555-1234
referral: John's Referral
```

**Format 2: Comma-separated**
```
555-1234, John's Referral
```

**Format 3: Mixed format**
```
phone: (555) 123-4567
referral_source: Marketing Campaign
```

**Format 4: With "referred by"**
```
555-2468, Referred by Sarah Mitchell from ABC Company
```

## Production Deployment

### Running as a Service (Windows)

Create a batch file `start_missing_data_service.bat`:
```batch
@echo off
cd C:\Users\aryeh\.openclaw\workspace\apps\crm-dashboard
python missing_data_workflow_service.py <BOT_TOKEN> <CHAT_ID>
pause
```

### Running as a Service (Linux/Mac)

Create a systemd service file `/etc/systemd/system/crm-missing-data.service`:
```ini
[Unit]
Description=CRM Missing Data Workflow Service
After=network.target

[Service]
Type=simple
User=<username>
WorkingDirectory=/path/to/apps/crm-dashboard
ExecStart=/usr/bin/python3 missing_data_workflow_service.py <BOT_TOKEN> <CHAT_ID>
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable crm-missing-data.service
sudo systemctl start crm-missing-data.service
```

## Troubleshooting

**Issue: Bot not receiving messages**
- Verify bot token is correct
- Verify Aryeh's chat ID is correct
- Check that @CRMMissingData_bot (or your bot name) is not blocked

**Issue: Replies not being parsed**
- Check console output for what text was received
- Verify reply format matches supported formats
- Look at regex patterns in `missing_data_bot.py`

**Issue: Database not updating**
- Verify `crm_data.db` file exists and is readable
- Check database permissions
- Look for SQL errors in console output

**Issue: Missing fields not detected**
- Verify field names match those in database
- Check that required fields list is correct in `missing_data_detector.py`
- Manually test with `python missing_data_detector.py`

## API Reference

### Missing Data Detector

```python
identify_missing_fields(lead_data: dict) -> dict
    Returns: {
        'missing': list,
        'lead_id': int,
        'lead_name': str,
        'has_critical_missing': bool
    }

check_lead_completeness(lead_data: dict) -> bool
    Returns: True if all required fields present

format_missing_message(missing_info: dict) -> str | None
    Returns: Formatted message or None if no missing fields
```

### Missing Data Bot

```python
MissingDataBot(bot_token: str, aryeh_chat_id: str)

send_missing_data_request(lead_id: int, lead_name: str, missing_fields: list) -> bool

parse_reply_message(text: str) -> dict
    Returns: {'phone': str, 'referral_source': str}

update_lead_from_telegram(lead_id: int, phone: str = None, referral_source: str = None) -> bool

send_confirmation(chat_id: str, lead_name: str) -> bool

run_polling()
    Infinite loop - listens for messages
```

## Notes

- **Async Processing**: Email parser continues immediately without waiting for missing data requests
- **Queue Persistence**: Missing data requests are stored in JSON file (survives bot restarts)
- **No Duplicate Requests**: Each lead only has one active missing data request
- **Safe Updates**: Database updates only happen for explicitly provided fields
- **Idempotent**: Re-running parser with same emails won't create duplicates
- **Transaction Safety**: Database updates wrapped in transactions with rollback on error

## Contributing

To extend this workflow:

1. **Add new required fields**: Update `required_fields` list in `missing_data_detector.py`
2. **Support new reply formats**: Add regex pattern to `parse_reply_message()` in `missing_data_bot.py`
3. **Custom parsing logic**: Override methods in `MissingDataBot` class
4. **Database mapping**: Add field names to `update_lead_from_telegram()` method

## License

Part of CRM Dashboard system - All rights reserved
