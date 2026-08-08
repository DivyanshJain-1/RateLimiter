ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
BASE = len(ALPHABET)

def encode(num: int) -> str:
    if num == 0:
        return ALPHABET[0]
    result = ''
    while num > 0:
        result = ALPHABET[num % BASE] + result
        num = num // BASE
    return result

def decode(string: str) -> int:
    num = 0
    for char in string:
        num = num * BASE + ALPHABET.index(char)
    return num
