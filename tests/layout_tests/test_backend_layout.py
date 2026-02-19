import requests
import json
import sys

BASE_URL = "http://localhost:8001"

def test_layout_change():
    print("Testing Layout Change via AI...")
    
    payload = {
        "doc_id": "test-doc-123",
        "html": "<div class='page'><p>Content</p></div>",
        "instruction": "Set top margin to 50mm and header size to 25mm"
    }
    
    try:
        print(f"Sending request to {BASE_URL}/api/ai/edit-document...")
        response = requests.post(f"{BASE_URL}/api/ai/edit-document", json=payload)
        
        if response.status_code != 200:
            print(f"Error: Server returned {response.status_code}")
            print(response.text)
            return

        data = response.json()
        print("\nResponse received:")
        print(json.dumps(data, indent=2))
        
        # Verification
        success = True
        if "page_settings" in data:
            settings = data["page_settings"]
            
            # Check Margins
            margins = settings.get("margins", {})
            if margins.get("top") == 50:
                print("✅ PASS: Top margin correctly set to 50mm")
            else:
                print(f"❌ FAIL: Expected top margin 50, got {margins.get('top')}")
                success = False
                
            # Check Header Size
            if settings.get("headerSize") == 25:
                print("✅ PASS: Header size correctly set to 25mm")
            else:
                 print(f"❌ FAIL: Expected header size 25, got {settings.get('headerSize')}")
                 success = False
        else:
            print("❌ FAIL: page_settings not found in response")
            success = False
            
        if success:
            print("\n🎉 Layout Test Passed!")
        else:
            print("\n⚠️ Layout Test Failed")
            
    except Exception as e:
        print(f"ERROR: {e}")
        sys.exit(1)

if __name__ == "__main__":
    test_layout_change()
