"""
Script điều phối sinh dữ liệu tổng hợp (3 mốc thực nghiệm):
- python seed_data.py 5k    (hoặc python seed_5k.py):    Đảm bảo CSDL ở mốc 5.000 bản ghi gốc
- python seed_data.py 50k   (hoặc python seed_50k.py):   Đảm bảo CSDL ở mốc 50.000 bản ghi
- python seed_data.py 100k  (hoặc python seed_100k.py):  Đảm bảo CSDL ở mốc 100.000 bản ghi

Cả 3 file đều độc lập, thông minh và có tính lũy đẳng:
- Từ 0 chạy 50k -> ra đúng 50k (5k đầu trùng khớp với file 5k).
- Từ 5k chạy 50k -> chỉ nạp thêm 45k, ra đúng 50k.
- Từ 0 chạy 100k -> ra đúng 100k (kế thừa trọn vẹn mốc 5k và 50k).
- Từ 100k chạy 50k hoặc 5k -> tự động thu hồi về đúng mốc tương ứng.
"""
import sys
from seed_5k import ensure_5k
from seed_50k import ensure_50k
from seed_100k import ensure_100k


if __name__ == "__main__":
    args = [a.lower() for a in sys.argv[1:]]

    if any(a in args for a in ["100k", "--100k", "--to-100k", "--all"]):
        ensure_100k()
    elif any(a in args for a in ["50k", "--50k", "--to-50k"]):
        ensure_50k()
    elif any(a in args for a in ["5k", "--5k", "--reset", "--force"]):
        force = "--reset" in args or "--force" in args
        ensure_5k(force_reset=force)
    else:
        print("Cách sử dụng:")
        print("  python seed_data.py 5k    (hoặc chạy trực tiếp: python seed_5k.py)")
        print("  python seed_data.py 50k   (hoặc chạy trực tiếp: python seed_50k.py)")
        print("  python seed_data.py 100k  (hoặc chạy trực tiếp: python seed_100k.py)")
        print("-" * 50)
        ensure_5k()
