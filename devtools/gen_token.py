"""Generate cryptographically secure alphanumeric or numeric strings (e.g. 32-char IndexNow key)."""
import argparse
import secrets
import string


def generate(length=32, mode='alnum'):
    if length < 1:
        raise ValueError('length must be >= 1')
    if mode == 'digits':
        alphabet = string.digits
    elif mode == 'lower':
        alphabet = string.ascii_lowercase + string.digits
    elif mode == 'hex':
        alphabet = '0123456789abcdef'
    else:
        alphabet = string.ascii_letters + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(length))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('length', nargs='?', type=int, default=32, help='String length (default: 32)')
    ap.add_argument('--digits', action='store_true', help='Digits only (0-9)')
    ap.add_argument('--lower', action='store_true', help='Lowercase letters + digits')
    ap.add_argument('--hex', action='store_true', help='Hexadecimal (0-9a-f)')
    ap.add_argument('--count', type=int, default=1, help='How many strings to generate')
    args = ap.parse_args()

    mode = 'digits' if args.digits else 'lower' if args.lower else 'hex' if args.hex else 'alnum'
    for _ in range(max(1, args.count)):
        print(generate(args.length, mode=mode))


if __name__ == '__main__':
    raise SystemExit(main())
