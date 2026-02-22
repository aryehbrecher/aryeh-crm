#!/usr/bin/env python3
"""
Missing Data Detection Module
- Identifies incomplete lead records in CRM
- Determines which required fields are missing
- Returns structured list of missing fields for follow-up
"""

def identify_missing_fields(lead_data):
    """
    Identify missing required fields in a lead record.
    
    Args:
        lead_data (dict): Lead information dictionary with keys like:
            - name, email, phone, referral_source, property_address, notes, stage
    
    Returns:
        dict: Structure like {
            "missing": ["phone", "referral_source"],
            "lead_id": 5,
            "lead_name": "John Smith",
            "has_critical_missing": True
        }
    """
    
    # Define required fields
    required_fields = ['name', 'email', 'phone', 'referral_source', 'property_address']
    optional_fields = ['notes', 'stage']
    
    # Check which fields are missing (empty or None)
    missing = []
    
    for field in required_fields:
        value = lead_data.get(field)
        
        # Consider a field missing if it's None, empty string, or whitespace-only
        if not value or (isinstance(value, str) and not value.strip()):
            missing.append(field)
    
    # Determine if there are critical missing fields
    critical_missing = len(missing) > 0
    
    # Build response
    result = {
        "missing": missing,
        "lead_id": lead_data.get('id'),
        "lead_name": lead_data.get('name', 'Unknown Lead'),
        "has_critical_missing": critical_missing,
    }
    
    return result


def check_lead_completeness(lead_data):
    """
    Check if a lead record is complete (all required fields present).
    
    Args:
        lead_data (dict): Lead information dictionary
    
    Returns:
        bool: True if all required fields are present, False otherwise
    """
    required_fields = ['name', 'email', 'phone', 'referral_source', 'property_address']
    
    for field in required_fields:
        value = lead_data.get(field)
        if not value or (isinstance(value, str) and not value.strip()):
            return False
    
    return True


def format_missing_message(missing_info):
    """
    Format missing field information for Telegram message.
    
    Args:
        missing_info (dict): Result from identify_missing_fields()
    
    Returns:
        str: Formatted message string
    """
    if not missing_info.get('has_critical_missing'):
        return None
    
    missing_fields = missing_info.get('missing', [])
    lead_name = missing_info.get('lead_name', 'Unknown')
    
    # Format field names for readability
    field_labels = {
        'name': 'Name',
        'email': 'Email',
        'phone': 'Phone',
        'referral_source': 'Referral Source',
        'property_address': 'Property Address',
    }
    
    formatted_fields = [field_labels.get(f, f.title()) for f in missing_fields]
    
    message = f"MISSING FOR [{lead_name}]: {', '.join(formatted_fields)}"
    return message


if __name__ == "__main__":
    # Test cases
    print("Testing missing_data_detector.py\n")
    
    # Test 1: Lead with name + email only
    lead1 = {
        'id': 1,
        'name': 'John Smith',
        'email': 'john@example.com',
        'phone': None,
        'referral_source': None,
        'property_address': None,
        'notes': 'Test lead',
        'stage': 'new'
    }
    
    result1 = identify_missing_fields(lead1)
    print(f"Test 1 - Lead with name + email only:")
    print(f"  Result: {result1}")
    print(f"  Message: {format_missing_message(result1)}")
    print(f"  Complete: {check_lead_completeness(lead1)}")
    print()
    
    # Test 2: Complete lead
    lead2 = {
        'id': 2,
        'name': 'Jane Doe',
        'email': 'jane@example.com',
        'phone': '555-1234',
        'referral_source': "Bob's Referral",
        'property_address': '123 Main St',
        'notes': 'Ready to proceed',
        'stage': 'pre-approval'
    }
    
    result2 = identify_missing_fields(lead2)
    print(f"Test 2 - Complete lead:")
    print(f"  Result: {result2}")
    print(f"  Message: {format_missing_message(result2)}")
    print(f"  Complete: {check_lead_completeness(lead2)}")
    print()
    
    # Test 3: Lead with minimal data
    lead3 = {
        'id': 3,
        'name': 'Bob Johnson',
        'email': None,
        'phone': None,
        'referral_source': None,
        'property_address': None,
    }
    
    result3 = identify_missing_fields(lead3)
    print(f"Test 3 - Lead with minimal data:")
    print(f"  Result: {result3}")
    print(f"  Message: {format_missing_message(result3)}")
    print(f"  Complete: {check_lead_completeness(lead3)}")
