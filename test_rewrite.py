import requests
import json

data = {
    "code": "def find_max(arr):\n    max_val = arr[0]\n    for i in range(len(arr)):\n        for j in range(len(arr)):\n            if arr[i] > max_val:\n                max_val = arr[i]\n    return max_val",
    "language": "python"
}

res = requests.post("http://127.0.0.1:8000/api/rewrite", json=data)
print(json.dumps(res.json(), indent=2))
