import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MongoClient, type Db } from 'mongodb';
import { normalizeSkillLevel } from '../src/shared/tutorRules';
import {
  DIFFICULTY_LEVELS,
  type Attempt,
  type DebuggingSession,
  type Diagnosis,
  type DialogueTurn,
  type LearningMaterial,
  type LearningRecord,
  type PlatformSettings,
  type Question,
  type User,
} from '../src/shared/types';

interface ThinkCodeStoreSchema {
  users: User[];
  questions: Question[];
  sessions: DebuggingSession[];
  diagnosis: Diagnosis[];
  dialogueTurns: DialogueTurn[];
  attempts: Attempt[];
  learningRecords: LearningRecord[];
  learningMaterials: LearningMaterial[];
  platformSettings: PlatformSettings[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'thinkcode-db.json');

const SEED_QUESTIONS: Question[] = [
  // ================= BEGINNER LEVEL (1-10) – Very Easy =================
  {
    questionId: 'q-beg-1-hello-world',
    title: 'Print Hello World',
    description: 'Print the exact greeting Hello, World! on the screen.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 1,
    topic: 'Basic Output',
    sampleInput: 'None',
    starterCode: `print("Hello World")`,
    buggyExampleCode: `print("Hello World")`,
    defaultErrorText: 'Output shows "Hello World" instead of "Hello, World!".',
    expectedBehavior: 'Print Hello, World! with a comma and exclamation mark.',
    expectedOutput: 'Hello, World!',
    testCases: [
      {
        id: 'tc-beg-1',
        description: 'Prints Hello, World!',
        assertionCode: '',
        expectedOutput: 'Hello, World!',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    questionId: 'q-beg-2-add-two',
    title: 'Add Two Numbers',
    description: 'Add the two numbers a and b and print the sum.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 2,
    topic: 'Simple Variables',
    sampleInput: 'a = 5, b = 3',
    starterCode: `a = 5\nb = 3\ntotal = a - b\nprint(total)`,
    buggyExampleCode: `a = 5\nb = 3\ntotal = a - b\nprint(total)`,
    defaultErrorText: 'Output is 2 instead of 8.',
    expectedBehavior: 'Add a and b and print 8.',
    expectedOutput: '8',
    testCases: [
      {
        id: 'tc-beg-2',
        description: 'Prints 8 for 5 + 3',
        assertionCode: '',
        expectedOutput: '8',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:01:00.000Z',
  },
  {
    questionId: 'q-beg-3-even-odd',
    title: 'Check Even or Odd',
    description: 'Check whether num is Even or Odd using an if-else condition.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 3,
    topic: 'If-Else Conditions',
    sampleInput: 'num = 4',
    starterCode: `num = 4\nif num % 2 == 1:\n    print("Even")\nelse:\n    print("Odd")`,
    buggyExampleCode: `num = 4\nif num % 2 == 1:\n    print("Even")\nelse:\n    print("Odd")`,
    defaultErrorText: 'Output prints Odd for 4 instead of Even.',
    expectedBehavior: 'Print Even when num is divisible by 2, and Odd otherwise.',
    expectedOutput: 'Even',
    testCases: [
      {
        id: 'tc-beg-3',
        description: 'Prints Even for num = 4',
        assertionCode: '',
        expectedOutput: 'Even',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:02:00.000Z',
  },
  {
    questionId: 'q-beg-4-largest-two',
    title: 'Find the Largest of Two Numbers',
    description: 'Compare two numbers a and b and print the larger one.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 4,
    topic: 'If-Else Conditions',
    sampleInput: 'a = 12, b = 25',
    starterCode: `a = 12\nb = 25\nif a < b:\n    print(a)\nelse:\n    print(b)`,
    buggyExampleCode: `a = 12\nb = 25\nif a < b:\n    print(a)\nelse:\n    print(b)`,
    defaultErrorText: 'Output prints 12 instead of 25.',
    expectedBehavior: 'Print the larger value between a and b (25).',
    expectedOutput: '25',
    testCases: [
      {
        id: 'tc-beg-4',
        description: 'Prints 25 as the larger number',
        assertionCode: '',
        expectedOutput: '25',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:03:00.000Z',
  },
  {
    questionId: 'q-beg-5-print-1-10',
    title: 'Print Numbers from 1 to 10',
    description: 'Use a simple loop to print every number from 1 to 10, one per line.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 5,
    topic: 'Simple Loops',
    sampleInput: 'Range 1 to 10',
    starterCode: `for num in range(1, 10):\n    print(num)`,
    buggyExampleCode: `for num in range(1, 10):\n    print(num)`,
    defaultErrorText: 'Output stops at 9 instead of 10.',
    expectedBehavior: 'Print numbers 1, 2, 3, 4, 5, 6, 7, 8, 9, and 10.',
    expectedOutput: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10',
    testCases: [
      {
        id: 'tc-beg-5',
        description: 'Prints 1 through 10 inclusively',
        assertionCode: '',
        expectedOutput: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:04:00.000Z',
  },
  {
    questionId: 'q-beg-6-sum-1-5',
    title: 'Sum of Numbers from 1 to 5',
    description: 'Add the numbers from 1 to 5 into total and print the final sum.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 6,
    topic: 'Simple Loops',
    sampleInput: '1, 2, 3, 4, 5',
    starterCode: `total = 0\nfor num in range(1, 5):\n    total = total + num\nprint(total)`,
    buggyExampleCode: `total = 0\nfor num in range(1, 5):\n    total = total + num\nprint(total)`,
    defaultErrorText: 'Output is 10 instead of 15.',
    expectedBehavior: 'Add 1 + 2 + 3 + 4 + 5 and print 15.',
    expectedOutput: '15',
    testCases: [
      {
        id: 'tc-beg-6',
        description: 'Prints 15',
        assertionCode: '',
        expectedOutput: '15',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:05:00.000Z',
  },
  {
    questionId: 'q-beg-7-square',
    title: 'Calculate the Square of a Number',
    description: 'Multiply num by itself to find its square and print the answer.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 7,
    topic: 'Basic Arithmetic',
    sampleInput: 'num = 6',
    starterCode: `num = 6\ntotal = num * 2\nprint(total)`,
    buggyExampleCode: `num = 6\ntotal = num * 2\nprint(total)`,
    defaultErrorText: 'Output is 12 instead of 36.',
    expectedBehavior: 'Print 36 (6 squared).',
    expectedOutput: '36',
    testCases: [
      {
        id: 'tc-beg-7',
        description: 'Prints 36 for num = 6',
        assertionCode: '',
        expectedOutput: '36',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:06:00.000Z',
  },
  {
    questionId: 'q-beg-8-pos-neg',
    title: 'Check Positive or Negative',
    description: 'Check whether num is Positive or Negative and print the word.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 8,
    topic: 'If-Else Conditions',
    sampleInput: 'num = -7',
    starterCode: `num = -7\nif num < 0:\n    print("Positive")\nelse:\n    print("Negative")`,
    buggyExampleCode: `num = -7\nif num < 0:\n    print("Positive")\nelse:\n    print("Negative")`,
    defaultErrorText: 'Output prints Positive for -7 instead of Negative.',
    expectedBehavior: 'Print Negative when num is less than 0, and Positive otherwise.',
    expectedOutput: 'Negative',
    testCases: [
      {
        id: 'tc-beg-8',
        description: 'Prints Negative for num = -7',
        assertionCode: '',
        expectedOutput: 'Negative',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:07:00.000Z',
  },
  {
    questionId: 'q-beg-9-celsius-fahrenheit',
    title: 'Convert Celsius to Fahrenheit',
    description: 'Convert temperature c from Celsius to Fahrenheit using (c * 9 / 5) + 32.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 9,
    topic: 'Basic Arithmetic',
    sampleInput: 'c = 25',
    starterCode: `c = 25\nf = (c * 5 / 9) + 32\nprint(f)`,
    buggyExampleCode: `c = 25\nf = (c * 5 / 9) + 32\nprint(f)`,
    defaultErrorText: 'Output is 45.888888888888886 instead of 77.0.',
    expectedBehavior: 'Convert 25 Celsius to 77.0 Fahrenheit.',
    expectedOutput: '77.0',
    testCases: [
      {
        id: 'tc-beg-9',
        description: 'Prints 77.0 for c = 25',
        assertionCode: '',
        expectedOutput: '77.0',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:08:00.000Z',
  },
  {
    questionId: 'q-beg-10-count-list',
    title: 'Count Elements in a List',
    description: 'Count how many items are inside the list nums and print the total count.',
    programmingLanguage: 'Python',
    difficulty: 'Beginner',
    orderIndex: 10,
    topic: 'Basic Lists',
    sampleInput: 'nums = [4, 7, 2, 9]',
    starterCode: `nums = [4, 7, 2, 9]\ntotal = 0\nfor a in nums:\n    total = a\nprint(total)`,
    buggyExampleCode: `nums = [4, 7, 2, 9]\ntotal = 0\nfor a in nums:\n    total = a\nprint(total)`,
    defaultErrorText: 'Output prints 9 (the last item) instead of 4 (the count).',
    expectedBehavior: 'Count each element in nums and print 4.',
    expectedOutput: '4',
    testCases: [
      {
        id: 'tc-beg-10',
        description: 'Prints count 4 for [4, 7, 2, 9]',
        assertionCode: '',
        expectedOutput: '4',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:09:00.000Z',
  },

  // ================= MEDIUM LEVEL (1-10) – Easy to Moderate =================
  {
    questionId: 'q-med-1-reverse-string',
    title: 'Reverse a String',
    description: 'Write a function that reverses the characters of a string and returns the new string.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 1,
    topic: 'Strings',
    sampleInput: 'text = "hello"',
    starterCode: `def reverse_text(text):\n    res = ""\n    for ch in text:\n        res = res + ch\n    return res\n\nprint(reverse_text("hello"))`,
    buggyExampleCode: `def reverse_text(text):\n    res = ""\n    for ch in text:\n        res = res + ch\n    return res\n\nprint(reverse_text("hello"))`,
    defaultErrorText: 'Output is "hello" instead of "olleh".',
    expectedBehavior: 'reverse_text("hello") should return "olleh".',
    expectedOutput: 'olleh',
    testCases: [
      {
        id: 'tc-med-1a',
        description: 'reverse_text("hello") == "olleh"',
        assertionCode: 'assert reverse_text("hello") == "olleh"',
      },
      {
        id: 'tc-med-1b',
        description: 'reverse_text("code") == "edoc"',
        assertionCode: 'assert reverse_text("code") == "edoc"',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:10:00.000Z',
  },
  {
    questionId: 'q-med-2-largest-list',
    title: 'Find the Largest Element in a List',
    description: 'Return the biggest number from a list of numbers, including lists with negative numbers.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 2,
    topic: 'Lists',
    sampleInput: 'nums = [3, 9, 2, 14, 5]',
    starterCode: `def find_largest(nums):\n    big = 0\n    for a in nums:\n        if a < big:\n            big = a\n    return big\n\nprint(find_largest([3, 9, 2, 14, 5]))`,
    buggyExampleCode: `def find_largest(nums):\n    big = 0\n    for a in nums:\n        if a < big:\n            big = a\n    return big\n\nprint(find_largest([3, 9, 2, 14, 5]))`,
    defaultErrorText: 'Output is 0 instead of 14.',
    expectedBehavior: 'find_largest([3, 9, 2, 14, 5]) == 14 and find_largest([-5, -2, -9]) == -2.',
    expectedOutput: '14',
    testCases: [
      {
        id: 'tc-med-2a',
        description: 'find_largest([3, 9, 2, 14, 5]) == 14',
        assertionCode: 'assert find_largest([3, 9, 2, 14, 5]) == 14',
      },
      {
        id: 'tc-med-2b',
        description: 'find_largest([-5, -2, -9]) == -2',
        assertionCode: 'assert find_largest([-5, -2, -9]) == -2',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:11:00.000Z',
  },
  {
    questionId: 'q-med-3-palindrome',
    title: 'Check Whether a Word is a Palindrome',
    description: 'Check if a word reads the same forwards and backwards (True or False).',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 3,
    topic: 'Strings',
    sampleInput: 'word = "level"',
    starterCode: `def is_palindrome(word):\n    left = 0\n    right = len(word)\n    while left < right:\n        if word[left] != word[right]:\n            return False\n        left += 1\n        right -= 1\n    return True\n\nprint(is_palindrome("level"))`,
    buggyExampleCode: `def is_palindrome(word):\n    left = 0\n    right = len(word)\n    while left < right:\n        if word[left] != word[right]:\n            return False\n        left += 1\n        right -= 1\n    return True\n\nprint(is_palindrome("level"))`,
    defaultErrorText: 'IndexError: string index out of range',
    expectedBehavior: 'is_palindrome("level") returns True and is_palindrome("hello") returns False.',
    expectedOutput: 'True',
    testCases: [
      {
        id: 'tc-med-3a',
        description: 'is_palindrome("level") == True',
        assertionCode: 'assert is_palindrome("level") == True',
      },
      {
        id: 'tc-med-3b',
        description: 'is_palindrome("hello") == False',
        assertionCode: 'assert is_palindrome("hello") == False',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:12:00.000Z',
  },
  {
    questionId: 'q-med-4-count-vowels',
    title: 'Count Vowels in a String',
    description: 'Count how many vowels (a, e, i, o, u) appear in a lowercase string.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 4,
    topic: 'Strings',
    sampleInput: 'text = "umbrella"',
    starterCode: `def count_vowels(text):\n    total = 0\n    for ch in text:\n        if ch in "aeio":\n            total += 1\n    return total\n\nprint(count_vowels("umbrella"))`,
    buggyExampleCode: `def count_vowels(text):\n    total = 0\n    for ch in text:\n        if ch in "aeio":\n            total += 1\n    return total\n\nprint(count_vowels("umbrella"))`,
    defaultErrorText: 'Output is 2 for "umbrella" instead of 3.',
    expectedBehavior: 'count_vowels("umbrella") returns 3 (u, e, a).',
    expectedOutput: '3',
    testCases: [
      {
        id: 'tc-med-4a',
        description: 'count_vowels("umbrella") == 3',
        assertionCode: 'assert count_vowels("umbrella") == 3',
      },
      {
        id: 'tc-med-4b',
        description: 'count_vowels("apple") == 2',
        assertionCode: 'assert count_vowels("apple") == 2',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:13:00.000Z',
  },
  {
    questionId: 'q-med-5-sum-list',
    title: 'Find the Sum of List Elements',
    description: 'Add all numbers in a list together and return the total.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 5,
    topic: 'Lists',
    sampleInput: 'nums = [2, 4, 6, 8]',
    starterCode: `def sum_list(nums):\n    total = 1\n    for num in nums:\n        total += num\n    return total\n\nprint(sum_list([2, 4, 6, 8]))`,
    buggyExampleCode: `def sum_list(nums):\n    total = 1\n    for num in nums:\n        total += num\n    return total\n\nprint(sum_list([2, 4, 6, 8]))`,
    defaultErrorText: 'Output is 21 instead of 20.',
    expectedBehavior: 'sum_list([2, 4, 6, 8]) returns 20 and sum_list([]) returns 0.',
    expectedOutput: '20',
    testCases: [
      {
        id: 'tc-med-5a',
        description: 'sum_list([2, 4, 6, 8]) == 20',
        assertionCode: 'assert sum_list([2, 4, 6, 8]) == 20',
      },
      {
        id: 'tc-med-5b',
        description: 'sum_list([]) == 0',
        assertionCode: 'assert sum_list([]) == 0',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:14:00.000Z',
  },
  {
    questionId: 'q-med-6-remove-dups',
    title: 'Remove Duplicate Elements',
    description: 'Return a new list keeping only the first copy of each number.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 6,
    topic: 'Lists',
    sampleInput: 'nums = [1, 2, 2, 3, 1]',
    starterCode: `def remove_duplicates(nums):\n    result = []\n    for num in nums:\n        if num in result:\n            result.append(num)\n    return result\n\nprint(remove_duplicates([1, 2, 2, 3, 1]))`,
    buggyExampleCode: `def remove_duplicates(nums):\n    result = []\n    for num in nums:\n        if num in result:\n            result.append(num)\n    return result\n\nprint(remove_duplicates([1, 2, 2, 3, 1]))`,
    defaultErrorText: 'Output is [] instead of [1, 2, 3].',
    expectedBehavior: 'remove_duplicates([1, 2, 2, 3, 1]) returns [1, 2, 3].',
    expectedOutput: '[1, 2, 3]',
    testCases: [
      {
        id: 'tc-med-6a',
        description: 'remove_duplicates([1, 2, 2, 3, 1]) == [1, 2, 3]',
        assertionCode: 'assert remove_duplicates([1, 2, 2, 3, 1]) == [1, 2, 3]',
      },
      {
        id: 'tc-med-6b',
        description: 'remove_duplicates([5, 5]) == [5]',
        assertionCode: 'assert remove_duplicates([5, 5]) == [5]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:15:00.000Z',
  },
  {
    questionId: 'q-med-7-factorial',
    title: 'Find the Factorial of a Number',
    description: 'Multiply all numbers from 1 up to num (so factorial(5) = 120, and factorial(0) = 1).',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 7,
    topic: 'Loops & Math',
    sampleInput: 'num = 5',
    starterCode: `def factorial(num):\n    total = 0\n    for a in range(1, num + 1):\n        total = total * a\n    return total\n\nprint(factorial(5))`,
    buggyExampleCode: `def factorial(num):\n    total = 0\n    for a in range(1, num + 1):\n        total = total * a\n    return total\n\nprint(factorial(5))`,
    defaultErrorText: 'Output is 0 instead of 120.',
    expectedBehavior: 'factorial(5) returns 120 and factorial(0) returns 1.',
    expectedOutput: '120',
    testCases: [
      {
        id: 'tc-med-7a',
        description: 'factorial(5) == 120',
        assertionCode: 'assert factorial(5) == 120',
      },
      {
        id: 'tc-med-7b',
        description: 'factorial(0) == 1',
        assertionCode: 'assert factorial(0) == 1',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:16:00.000Z',
  },
  {
    questionId: 'q-med-8-mult-table',
    title: 'Print Multiplication Table',
    description: 'Return the first 5 multiples of num as a list (from num*1 to num*5).',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 8,
    topic: 'Loops',
    sampleInput: 'num = 3',
    starterCode: `def mult_table(num):\n    rows = []\n    for a in range(1, 5):\n        rows.append(num * a)\n    return rows\n\nprint(mult_table(3))`,
    buggyExampleCode: `def mult_table(num):\n    rows = []\n    for a in range(1, 5):\n        rows.append(num * a)\n    return rows\n\nprint(mult_table(3))`,
    defaultErrorText: 'Output stops at [3, 6, 9, 12] and misses 15.',
    expectedBehavior: 'mult_table(3) returns [3, 6, 9, 12, 15].',
    expectedOutput: '[3, 6, 9, 12, 15]',
    testCases: [
      {
        id: 'tc-med-8a',
        description: 'mult_table(3) == [3, 6, 9, 12, 15]',
        assertionCode: 'assert mult_table(3) == [3, 6, 9, 12, 15]',
      },
      {
        id: 'tc-med-8b',
        description: 'mult_table(4) == [4, 8, 12, 16, 20]',
        assertionCode: 'assert mult_table(4) == [4, 8, 12, 16, 20]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:17:00.000Z',
  },
  {
    questionId: 'q-med-9-common-elements',
    title: 'Find Common Elements in Two Lists',
    description: 'Return a list of numbers that appear in both list a and list b without repeats.',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 9,
    topic: 'Lists',
    sampleInput: 'a = [1, 2, 3], b = [2, 3, 4]',
    starterCode: `def common_items(a, b):\n    out = []\n    for num in a:\n        if num not in b and num not in out:\n            out.append(num)\n    return out\n\nprint(common_items([1, 2, 3], [2, 3, 4]))`,
    buggyExampleCode: `def common_items(a, b):\n    out = []\n    for num in a:\n        if num not in b and num not in out:\n            out.append(num)\n    return out\n\nprint(common_items([1, 2, 3], [2, 3, 4]))`,
    defaultErrorText: 'Output returns [1] instead of [2, 3].',
    expectedBehavior: 'common_items([1, 2, 3], [2, 3, 4]) returns [2, 3].',
    expectedOutput: '[2, 3]',
    testCases: [
      {
        id: 'tc-med-9a',
        description: 'common_items([1, 2, 3], [2, 3, 4]) == [2, 3]',
        assertionCode: 'assert common_items([1, 2, 3], [2, 3, 4]) == [2, 3]',
      },
      {
        id: 'tc-med-9b',
        description: 'common_items([1, 1, 2], [1, 3]) == [1]',
        assertionCode: 'assert common_items([1, 1, 2], [1, 3]) == [1]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:18:00.000Z',
  },
  {
    questionId: 'q-med-10-count-even-odd',
    title: 'Count Even and Odd Numbers in a List',
    description: 'Count how many even numbers and odd numbers are in nums and return (even, odd).',
    programmingLanguage: 'Python',
    difficulty: 'Medium',
    orderIndex: 10,
    topic: 'Loops & Lists',
    sampleInput: 'nums = [1, 2, 3, 4, 5]',
    starterCode: `def count_even_odd(nums):\n    even = 0\n    odd = 0\n    for num in nums:\n        if num % 2 == 0:\n            even += 1\n    return (even, odd)\n\nprint(count_even_odd([1, 2, 3, 4, 5]))`,
    buggyExampleCode: `def count_even_odd(nums):\n    even = 0\n    odd = 0\n    for num in nums:\n        if num % 2 == 0:\n            even += 1\n    return (even, odd)\n\nprint(count_even_odd([1, 2, 3, 4, 5]))`,
    defaultErrorText: 'Output returns (2, 0) instead of (2, 3) because odd is never incremented.',
    expectedBehavior: 'count_even_odd([1, 2, 3, 4, 5]) returns (2, 3).',
    expectedOutput: '(2, 3)',
    testCases: [
      {
        id: 'tc-med-10a',
        description: 'count_even_odd([1, 2, 3, 4, 5]) == (2, 3)',
        assertionCode: 'assert count_even_odd([1, 2, 3, 4, 5]) == (2, 3)',
      },
      {
        id: 'tc-med-10b',
        description: 'count_even_odd([2, 4]) == (2, 0)',
        assertionCode: 'assert count_even_odd([2, 4]) == (2, 0)',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:19:00.000Z',
  },

  // ================= ADVANCED LEVEL (1-10) – Moderate to Hard =================
  {
    questionId: 'q-adv-1-second-largest',
    title: 'Find the Second-Largest Number in a List',
    description: 'Find and return the second-largest unique number in a list.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 1,
    topic: 'Lists & Logic',
    sampleInput: 'nums = [50, 20, 40, 10]',
    starterCode: `def second_largest(nums):\n    first = nums[0]\n    second = nums[0]\n    for num in nums:\n        if num > first:\n            second = first\n            first = num\n    return second\n\nprint(second_largest([50, 20, 40, 10]))`,
    buggyExampleCode: `def second_largest(nums):\n    first = nums[0]\n    second = nums[0]\n    for num in nums:\n        if num > first:\n            second = first\n            first = num\n    return second\n\nprint(second_largest([50, 20, 40, 10]))`,
    defaultErrorText: 'Returns 50 instead of 40 when the largest number is at index 0.',
    expectedBehavior: 'second_largest([50, 20, 40, 10]) returns 40.',
    expectedOutput: '40',
    testCases: [
      {
        id: 'tc-adv-1a',
        description: 'second_largest([50, 20, 40, 10]) == 40',
        assertionCode: 'assert second_largest([50, 20, 40, 10]) == 40',
      },
      {
        id: 'tc-adv-1b',
        description: 'second_largest([10, 35, 25, 45]) == 35',
        assertionCode: 'assert second_largest([10, 35, 25, 45]) == 35',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:20:00.000Z',
  },
  {
    questionId: 'q-adv-2-binary-search',
    title: 'Implement Linear and Binary Search',
    description: 'Use binary search to return the index of target in a sorted list, or -1 if not found.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 2,
    topic: 'Searching',
    sampleInput: 'nums = [2, 4, 6, 8], target = 5',
    starterCode: `def binary_search(nums, target):\n    left = 0\n    right = len(nums) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if nums[mid] == target:\n            return mid\n        elif nums[mid] < target:\n            left = mid\n        else:\n            right = mid\n    return -1\n\nprint(binary_search([2, 4, 6, 8], 5))`,
    buggyExampleCode: `def binary_search(nums, target):\n    left = 0\n    right = len(nums) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if nums[mid] == target:\n            return mid\n        elif nums[mid] < target:\n            left = mid\n        else:\n            right = mid\n    return -1\n\nprint(binary_search([2, 4, 6, 8], 5))`,
    defaultErrorText: 'ExecutionTimeLimitError: Infinite loop when target is missing.',
    expectedBehavior: 'binary_search([2, 4, 6, 8], 5) returns -1 and binary_search([2, 4, 6, 8], 6) returns 2.',
    expectedOutput: '-1',
    testCases: [
      {
        id: 'tc-adv-2a',
        description: 'Missing target returns -1',
        assertionCode: 'assert binary_search([2, 4, 6, 8], 5) == -1',
      },
      {
        id: 'tc-adv-2b',
        description: 'Present target returns index 2',
        assertionCode: 'assert binary_search([2, 4, 6, 8], 6) == 2',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:21:00.000Z',
  },
  {
    questionId: 'q-adv-3-bubble-sort',
    title: 'Sort a List Using Bubble Sort',
    description: 'Sort a list of numbers from smallest to largest using bubble sort.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 3,
    topic: 'Sorting',
    sampleInput: 'nums = [5, 1, 4, 2]',
    starterCode: `def bubble_sort(nums):\n    n = len(nums)\n    for i in range(n):\n        for j in range(0, n - i - 1):\n            if nums[j] < nums[j + 1]:\n                nums[j], nums[j + 1] = nums[j + 1], nums[j]\n    return nums\n\nprint(bubble_sort([5, 1, 4, 2]))`,
    buggyExampleCode: `def bubble_sort(nums):\n    n = len(nums)\n    for i in range(n):\n        for j in range(0, n - i - 1):\n            if nums[j] < nums[j + 1]:\n                nums[j], nums[j + 1] = nums[j + 1], nums[j]\n    return nums\n\nprint(bubble_sort([5, 1, 4, 2]))`,
    defaultErrorText: 'Output sorts descending [5, 4, 2, 1] instead of ascending [1, 2, 4, 5].',
    expectedBehavior: 'bubble_sort([5, 1, 4, 2]) returns [1, 2, 4, 5].',
    expectedOutput: '[1, 2, 4, 5]',
    testCases: [
      {
        id: 'tc-adv-3a',
        description: 'bubble_sort([5, 1, 4, 2]) == [1, 2, 4, 5]',
        assertionCode: 'assert bubble_sort([5, 1, 4, 2]) == [1, 2, 4, 5]',
      },
      {
        id: 'tc-adv-3b',
        description: 'bubble_sort([9, 3, 7]) == [3, 7, 9]',
        assertionCode: 'assert bubble_sort([9, 3, 7]) == [3, 7, 9]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:22:00.000Z',
  },
  {
    questionId: 'q-adv-4-balanced-parens',
    title: 'Check Balanced Parentheses',
    description: 'Use a stack to check if brackets (), [], and {} match and close properly.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 4,
    topic: 'Stack',
    sampleInput: 'text = "(("',
    starterCode: `def is_balanced(text):\n    stack = []\n    pairs = {")": "(", "]": "[", "}": "{"}\n    for ch in text:\n        if ch in "([{":\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return True\n\nprint(is_balanced("(("))`,
    buggyExampleCode: `def is_balanced(text):\n    stack = []\n    pairs = {")": "(", "]": "[", "}": "{"}\n    for ch in text:\n        if ch in "([{":\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return True\n\nprint(is_balanced("(("))`,
    defaultErrorText: 'Output returns True for "((" instead of False.',
    expectedBehavior: 'is_balanced("((") returns False and is_balanced("([])") returns True.',
    expectedOutput: 'False',
    testCases: [
      {
        id: 'tc-adv-4a',
        description: 'Unclosed brackets "((" -> False',
        assertionCode: 'assert is_balanced("((") == False',
      },
      {
        id: 'tc-adv-4b',
        description: 'Valid nesting "([{}])" -> True',
        assertionCode: 'assert is_balanced("([{}])") == True',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:23:00.000Z',
  },
  {
    questionId: 'q-adv-5-dup-chars',
    title: 'Find Duplicate Characters in a String',
    description: 'Return a list of characters that appear more than once in text, in order of discovery.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 5,
    topic: 'Strings & Dictionaries',
    sampleInput: 'text = "banana"',
    starterCode: `def find_dup_chars(text):\n    counts = {}\n    dups = []\n    for ch in text:\n        counts[ch] = counts[ch] + 1\n    for ch in counts:\n        if counts[ch] > 1:\n            dups.append(ch)\n    return dups\n\nprint(find_dup_chars("banana"))`,
    buggyExampleCode: `def find_dup_chars(text):\n    counts = {}\n    dups = []\n    for ch in text:\n        counts[ch] = counts[ch] + 1\n    for ch in counts:\n        if counts[ch] > 1:\n            dups.append(ch)\n    return dups\n\nprint(find_dup_chars("banana"))`,
    defaultErrorText: "KeyError: 'b'",
    expectedBehavior: 'find_dup_chars("banana") returns ["a", "n"].',
    expectedOutput: "['a', 'n']",
    testCases: [
      {
        id: 'tc-adv-5a',
        description: 'find_dup_chars("banana") == ["a", "n"]',
        assertionCode: 'assert set(find_dup_chars("banana")) == {"a", "n"} and len(find_dup_chars("banana")) == 2',
      },
      {
        id: 'tc-adv-5b',
        description: 'find_dup_chars("abc") == []',
        assertionCode: 'assert find_dup_chars("abc") == []',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:24:00.000Z',
  },
  {
    questionId: 'q-adv-6-merge-sorted',
    title: 'Merge Two Sorted Lists',
    description: 'Combine two already sorted lists a and b into one sorted list.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 6,
    topic: 'Lists & Two Pointers',
    sampleInput: 'a = [1, 4], b = [2, 3, 5]',
    starterCode: `def merge_lists(a, b):\n    i = 0\n    j = 0\n    out = []\n    while i < len(a) and j < len(b):\n        if a[i] < b[j]:\n            out.append(a[i])\n            i += 1\n        else:\n            out.append(b[j])\n            j += 1\n    return out\n\nprint(merge_lists([1, 4], [2, 3, 5]))`,
    buggyExampleCode: `def merge_lists(a, b):\n    i = 0\n    j = 0\n    out = []\n    while i < len(a) and j < len(b):\n        if a[i] < b[j]:\n            out.append(a[i])\n            i += 1\n        else:\n            out.append(b[j])\n            j += 1\n    return out\n\nprint(merge_lists([1, 4], [2, 3, 5]))`,
    defaultErrorText: 'Output drops leftover element 5, returning [1, 2, 3, 4].',
    expectedBehavior: 'merge_lists([1, 4], [2, 3, 5]) returns [1, 2, 3, 4, 5].',
    expectedOutput: '[1, 2, 3, 4, 5]',
    testCases: [
      {
        id: 'tc-adv-6a',
        description: 'merge_lists([1, 4], [2, 3, 5]) == [1, 2, 3, 4, 5]',
        assertionCode: 'assert merge_lists([1, 4], [2, 3, 5]) == [1, 2, 3, 4, 5]',
      },
      {
        id: 'tc-adv-6b',
        description: 'merge_lists([], [1, 2]) == [1, 2]',
        assertionCode: 'assert merge_lists([], [1, 2]) == [1, 2]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:25:00.000Z',
  },
  {
    questionId: 'q-adv-7-recursion-digits',
    title: 'Sum of Digits Using Simple Recursion',
    description: 'Use recursion to add all digits of a non-negative integer num.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 7,
    topic: 'Recursion',
    sampleInput: 'num = 123',
    starterCode: `def sum_digits(num):\n    if num == 0:\n        return 1\n    return (num % 10) + sum_digits(num // 10)\n\nprint(sum_digits(123))`,
    buggyExampleCode: `def sum_digits(num):\n    if num == 0:\n        return 1\n    return (num % 10) + sum_digits(num // 10)\n\nprint(sum_digits(123))`,
    defaultErrorText: 'Output returns 7 instead of 6 because base case returns 1.',
    expectedBehavior: 'sum_digits(123) returns 6 (1 + 2 + 3).',
    expectedOutput: '6',
    testCases: [
      {
        id: 'tc-adv-7a',
        description: 'sum_digits(123) == 6',
        assertionCode: 'assert sum_digits(123) == 6',
      },
      {
        id: 'tc-adv-7b',
        description: 'sum_digits(405) == 9',
        assertionCode: 'assert sum_digits(405) == 9',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:26:00.000Z',
  },
  {
    questionId: 'q-adv-8-stack-ops',
    title: 'Implement Stack Operations',
    description: 'Process push and pop commands on a stack and return the final stack list.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 8,
    topic: 'Stack',
    sampleInput: 'ops = ["push 5", "push 8", "pop", "push 2"]',
    starterCode: `def run_stack(ops):\n    stack = []\n    for op in ops:\n        if op.startswith("push "):\n            val = int(op.split()[1])\n            stack.append(val)\n        elif op == "pop":\n            stack.pop(0)\n    return stack\n\nprint(run_stack(["push 5", "push 8", "pop", "push 2"]))`,
    buggyExampleCode: `def run_stack(ops):\n    stack = []\n    for op in ops:\n        if op.startswith("push "):\n            val = int(op.split()[1])\n            stack.append(val)\n        elif op == "pop":\n            stack.pop(0)\n    return stack\n\nprint(run_stack(["push 5", "push 8", "pop", "push 2"]))`,
    defaultErrorText: 'Output returns [8, 2] (FIFO queue behavior) instead of [5, 2] (LIFO stack).',
    expectedBehavior: 'Pop removes the most recently pushed item (8), leaving [5, 2].',
    expectedOutput: '[5, 2]',
    testCases: [
      {
        id: 'tc-adv-8a',
        description: 'LIFO push/pop yields [5, 2]',
        assertionCode: 'assert run_stack(["push 5", "push 8", "pop", "push 2"]) == [5, 2]',
      },
      {
        id: 'tc-adv-8b',
        description: 'Safely ignores pop on empty stack',
        assertionCode: 'assert run_stack(["pop", "push 9"]) == [9]',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:27:00.000Z',
  },
  {
    questionId: 'q-adv-9-missing-number',
    title: 'Find the Missing Number in a Sequence',
    description: 'Given numbers from 1 to n with one number missing, return the missing number.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 9,
    topic: 'Math & Lists',
    sampleInput: 'nums = [1, 2, 4, 5], n = 5',
    starterCode: `def find_missing(nums, n):\n    expected = n * (n - 1) // 2\n    actual = sum(nums)\n    return expected - actual\n\nprint(find_missing([1, 2, 4, 5], 5))`,
    buggyExampleCode: `def find_missing(nums, n):\n    expected = n * (n - 1) // 2\n    actual = sum(nums)\n    return expected - actual\n\nprint(find_missing([1, 2, 4, 5], 5))`,
    defaultErrorText: 'Output is -2 instead of 3.',
    expectedBehavior: 'find_missing([1, 2, 4, 5], 5) returns 3.',
    expectedOutput: '3',
    testCases: [
      {
        id: 'tc-adv-9a',
        description: 'find_missing([1, 2, 4, 5], 5) == 3',
        assertionCode: 'assert find_missing([1, 2, 4, 5], 5) == 3',
      },
      {
        id: 'tc-adv-9b',
        description: 'find_missing([1, 3], 3) == 2',
        assertionCode: 'assert find_missing([1, 3], 3) == 2',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:28:00.000Z',
  },
  {
    questionId: 'q-adv-10-max-subarray',
    title: 'Maximum Sum of a Subarray',
    description: 'Find the largest total possible from a contiguous slice of numbers in nums.',
    programmingLanguage: 'Python',
    difficulty: 'Advanced',
    orderIndex: 10,
    topic: 'Arrays & Subarrays',
    sampleInput: 'nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]',
    starterCode: `def max_subarray(nums):\n    best = 0\n    current = 0\n    for num in nums:\n        current = max(num, current + num)\n        best = max(best, current)\n    return best\n\nprint(max_subarray([-5, -2, -8]))`,
    buggyExampleCode: `def max_subarray(nums):\n    best = 0\n    current = 0\n    for num in nums:\n        current = max(num, current + num)\n        best = max(best, current)\n    return best\n\nprint(max_subarray([-5, -2, -8]))`,
    defaultErrorText: 'Output returns 0 for [-5, -2, -8] instead of -2.',
    expectedBehavior: 'max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]) == 6 and max_subarray([-5, -2, -8]) == -2.',
    expectedOutput: '-2',
    testCases: [
      {
        id: 'tc-adv-10a',
        description: 'All negative list [-5, -2, -8] -> -2',
        assertionCode: 'assert max_subarray([-5, -2, -8]) == -2',
      },
      {
        id: 'tc-adv-10b',
        description: 'Mixed list -> 6',
        assertionCode: 'assert max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]) == 6',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:29:00.000Z',
  },

  // ================= EXTREME LEVEL (1-8) – Challenging =================
  {
    questionId: 'q-ext-1-nqueens',
    title: 'Solve the N-Queens Problem',
    description: 'Count how many valid ways n queens can be placed on an n x n chessboard without attacking each other.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 1,
    topic: 'Backtracking',
    sampleInput: 'n = 4',
    starterCode: `def total_n_queens(n):\n    cols = set()\n    diag1 = set()\n    diag2 = set()\n    def backtrack(r):\n        if r == n:\n            return 1\n        total = 0\n        for c in range(n):\n            if c in cols or (r - c) in diag1 or (r - c) in diag2:\n                continue\n            cols.add(c); diag1.add(r - c); diag2.add(r - c)\n            total += backtrack(r + 1)\n            cols.remove(c); diag1.remove(r - c); diag2.remove(r - c)\n        return total\n    return backtrack(0)\n\nprint(total_n_queens(4))`,
    buggyExampleCode: `def total_n_queens(n):\n    cols = set()\n    diag1 = set()\n    diag2 = set()\n    def backtrack(r):\n        if r == n:\n            return 1\n        total = 0\n        for c in range(n):\n            if c in cols or (r - c) in diag1 or (r - c) in diag2:\n                continue\n            cols.add(c); diag1.add(r - c); diag2.add(r - c)\n            total += backtrack(r + 1)\n            cols.remove(c); diag1.remove(r - c); diag2.remove(r - c)\n        return total\n    return backtrack(0)`,
    defaultErrorText: 'Anti-diagonal check uses r - c twice instead of r + c.',
    expectedBehavior: 'total_n_queens(4) returns 2 and total_n_queens(5) returns 10.',
    expectedOutput: '2',
    testCases: [
      {
        id: 'tc-ext-1a',
        description: 'total_n_queens(4) == 2',
        assertionCode: 'assert total_n_queens(4) == 2',
      },
      {
        id: 'tc-ext-1b',
        description: 'total_n_queens(5) == 10',
        assertionCode: 'assert total_n_queens(5) == 10',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:30:00.000Z',
  },
  {
    questionId: 'q-ext-2-dijkstra',
    title: "Implement Dijkstra's Algorithm",
    description: 'Find the shortest weighted distance from start to every node in a directed graph.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 2,
    topic: 'Graph Algorithms',
    sampleInput: 'graph = {"A": [("B", 1), ("C", 4)], "B": [("C", 2)], "C": []}, start = "A"',
    starterCode: `def dijkstra(graph, start):\n    dist = {node: float("inf") for node in graph}\n    dist[start] = 0\n    visited = set()\n    while len(visited) < len(graph):\n        u = None\n        for node in graph:\n            if node not in visited and (u is None or dist[node] < dist[u]):\n                u = node\n        if u is None:\n            break\n        visited.add(u)\n        for v, w in graph[u]:\n            if dist[u] > dist[v] + w:\n                dist[v] = dist[u] + w\n    return dist\n\ng = {"A": [("B", 1), ("C", 4)], "B": [("C", 2)], "C": []}\nprint(dijkstra(g, "A"))`,
    buggyExampleCode: `def dijkstra(graph, start):\n    dist = {node: float("inf") for node in graph}\n    dist[start] = 0\n    visited = set()\n    while len(visited) < len(graph):\n        u = None\n        for node in graph:\n            if node not in visited and (u is None or dist[node] < dist[u]):\n                u = node\n        if u is None:\n            break\n        visited.add(u)\n        for v, w in graph[u]:\n            if dist[u] > dist[v] + w:\n                dist[v] = dist[u] + w\n    return dist`,
    defaultErrorText: 'Logical Error: Relaxation condition compares dist[u] > dist[v] + w so distances never update.',
    expectedBehavior: 'dijkstra(g, "A") returns {"A": 0, "B": 1, "C": 3}.',
    expectedOutput: "{'A': 0, 'B': 1, 'C': 3}",
    testCases: [
      {
        id: 'tc-ext-2a',
        description: 'Finds shortest path A->B->C = 3',
        assertionCode: 'res = dijkstra({"A": [("B", 1), ("C", 4)], "B": [("C", 2)], "C": []}, "A")\nassert res == {"A": 0, "B": 1, "C": 3}',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:31:00.000Z',
  },
  {
    questionId: 'q-ext-3-coin-change',
    title: 'Solve the Coin Change Problem',
    description: 'Use Dynamic Programming to find the fewest coins needed to make amount, or -1 if impossible.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 3,
    topic: 'Dynamic Programming',
    sampleInput: 'coins = [1, 2, 5], amount = 11',
    starterCode: `def coin_change(coins, amount):\n    dp = [amount + 1] * (amount + 1)\n    dp[0] = 0\n    for a in range(1, amount + 1):\n        for c in coins:\n            if a - c >= 0:\n                dp[a] = min(dp[a], 1 + dp[a - c])\n    return dp[amount]\n\nprint(coin_change([2], 3))`,
    buggyExampleCode: `def coin_change(coins, amount):\n    dp = [amount + 1] * (amount + 1)\n    dp[0] = 0\n    for a in range(1, amount + 1):\n        for c in coins:\n            if a - c >= 0:\n                dp[a] = min(dp[a], 1 + dp[a - c])\n    return dp[amount]\n\nprint(coin_change([2], 3))`,
    defaultErrorText: 'Output returns 4 instead of -1 when amount cannot be formed.',
    expectedBehavior: 'coin_change([1, 2, 5], 11) returns 3 and coin_change([2], 3) returns -1.',
    expectedOutput: '-1',
    testCases: [
      {
        id: 'tc-ext-3a',
        description: 'coin_change([1, 2, 5], 11) == 3',
        assertionCode: 'assert coin_change([1, 2, 5], 11) == 3',
      },
      {
        id: 'tc-ext-3b',
        description: 'Impossible amount returns -1',
        assertionCode: 'assert coin_change([2], 3) == -1',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:32:00.000Z',
  },
  {
    questionId: 'q-ext-4-shortest-path',
    title: 'Find the Shortest Path in a Graph',
    description: 'Find the minimum number of edges between start and target using Breadth-First Search.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 4,
    topic: 'Graph Algorithms',
    sampleInput: 'graph = {"A": ["B", "C"], "B": ["A", "D"], "C": ["D"], "D": []}, start = "A", target = "D"',
    starterCode: `def shortest_path(graph, start, target):\n    queue = [(start, 0)]\n    visited = set()\n    while queue:\n        node, dist = queue.pop(0)\n        if node == target:\n            return dist\n        for nxt in graph.get(node, []):\n            if nxt not in visited:\n                queue.append((nxt, dist + 1))\n    return -1\n\ng = {"A": ["B", "C"], "B": ["A", "D"], "C": ["D"], "D": []}\nprint(shortest_path(g, "A", "Z"))`,
    buggyExampleCode: `def shortest_path(graph, start, target):\n    queue = [(start, 0)]\n    visited = set()\n    while queue:\n        node, dist = queue.pop(0)\n        if node == target:\n            return dist\n        for nxt in graph.get(node, []):\n            if nxt not in visited:\n                queue.append((nxt, dist + 1))\n    return -1`,
    defaultErrorText: 'ExecutionTimeLimitError: Infinite loop on cyclic graph because visited is never updated.',
    expectedBehavior: 'shortest_path(g, "A", "D") returns 2 and unreachable nodes return -1.',
    expectedOutput: '-1',
    testCases: [
      {
        id: 'tc-ext-4a',
        description: 'Finds shortest path length 2',
        assertionCode: 'assert shortest_path({"A": ["B", "C"], "B": ["A", "D"], "C": ["D"], "D": []}, "A", "D") == 2',
      },
      {
        id: 'tc-ext-4b',
        description: 'Handles cyclic unreachable graph without looping',
        assertionCode: 'assert shortest_path({"A": ["B"], "B": ["A"]}, "A", "Z") == -1',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:33:00.000Z',
  },
  {
    questionId: 'q-ext-5-tsp',
    title: 'Solve the Travelling Salesperson Problem',
    description: 'Find the minimum-cost tour visiting every city once and returning to city 0.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 5,
    topic: 'Bitmask DP',
    sampleInput: 'cost = [[0, 10, 15], [10, 0, 20], [15, 20, 0]]',
    starterCode: `def tsp(cost):\n    n = len(cost)\n    memo = {}\n    def solve(mask, pos):\n        if mask == (1 << n) - 1:\n            return 0\n        if (mask, pos) in memo:\n            return memo[(mask, pos)]\n        ans = float("inf")\n        for nxt in range(n):\n            if not (mask & (1 << nxt)):\n                ans = min(ans, cost[pos][nxt] + solve(mask | (1 << nxt), nxt))\n        memo[(mask, pos)] = ans\n        return ans\n    return solve(1, 0)\n\nprint(tsp([[0, 10, 15], [10, 0, 20], [15, 20, 0]]))`,
    buggyExampleCode: `def tsp(cost):\n    n = len(cost)\n    memo = {}\n    def solve(mask, pos):\n        if mask == (1 << n) - 1:\n            return 0`,
    defaultErrorText: 'Output omits the return cost back to city 0.',
    expectedBehavior: 'tsp([[0, 10, 15], [10, 0, 20], [15, 20, 0]]) returns 45.',
    expectedOutput: '45',
    testCases: [
      {
        id: 'tc-ext-5a',
        description: '3-city symmetric tour returns 45',
        assertionCode: 'assert tsp([[0, 10, 15], [10, 0, 20], [15, 20, 0]]) == 45',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:34:00.000Z',
  },
  {
    questionId: 'q-ext-6-lis',
    title: 'Find the Longest Increasing Subsequence',
    description: 'Return the length of the longest strictly increasing subsequence in nums.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 6,
    topic: 'Dynamic Programming',
    sampleInput: 'nums = [10, 9, 2, 5, 3, 7, 101, 18]',
    starterCode: `def length_of_lis(nums):\n    if not nums:\n        return 0\n    dp = [1] * len(nums)\n    for i in range(len(nums)):\n        for j in range(i):\n            if nums[j] <= nums[i]:\n                dp[i] = max(dp[i], dp[j] + 1)\n    return max(dp)\n\nprint(length_of_lis([7, 7, 7, 7]))`,
    buggyExampleCode: `def length_of_lis(nums):\n    if not nums:\n        return 0\n    dp = [1] * len(nums)\n    for i in range(len(nums)):\n        for j in range(i):\n            if nums[j] <= nums[i]:\n                dp[i] = max(dp[i], dp[j] + 1)\n    return max(dp)`,
    defaultErrorText: 'Output returns 4 for [7, 7, 7, 7] instead of 1.',
    expectedBehavior: 'length_of_lis([7, 7, 7, 7]) returns 1 and length_of_lis([10, 9, 2, 5, 3, 7, 101, 18]) returns 4.',
    expectedOutput: '1',
    testCases: [
      {
        id: 'tc-ext-6a',
        description: 'Strictly increasing rejects equal values [7, 7, 7, 7] -> 1',
        assertionCode: 'assert length_of_lis([7, 7, 7, 7]) == 1',
      },
      {
        id: 'tc-ext-6b',
        description: 'Standard LIS -> 4',
        assertionCode: 'assert length_of_lis([10, 9, 2, 5, 3, 7, 101, 18]) == 4',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:35:00.000Z',
  },
  {
    questionId: 'q-ext-7-subsets',
    title: 'Generate All Subsets Using Backtracking',
    description: 'Use backtracking to return all distinct subsets of a list of numbers.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 7,
    topic: 'Advanced Backtracking',
    sampleInput: 'nums = [1, 2]',
    starterCode: `def all_subsets(nums):\n    res = []\n    path = []\n    def dfs(i):\n        if i == len(nums):\n            res.append(path)\n            return\n        dfs(i + 1)\n        path.append(nums[i])\n        dfs(i + 1)\n        path.pop()\n    dfs(0)\n    return res\n\nprint(all_subsets([1, 2]))`,
    buggyExampleCode: `def all_subsets(nums):\n    res = []\n    path = []\n    def dfs(i):\n        if i == len(nums):\n            res.append(path)\n            return`,
    defaultErrorText: 'Output returns [[], [], [], []] because path is appended by reference instead of a copy.',
    expectedBehavior: 'all_subsets([1, 2]) returns 4 subsets: [], [2], [1], [1, 2].',
    expectedOutput: '[[], [2], [1], [1, 2]]',
    testCases: [
      {
        id: 'tc-ext-7a',
        description: 'Returns 4 distinct subsets for [1, 2]',
        assertionCode: 'out = all_subsets([1, 2])\nassert len(out) == 4 and [1, 2] in out and [] in out',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:36:00.000Z',
  },
  {
    questionId: 'q-ext-8-knapsack',
    title: '0/1 Knapsack Dynamic Programming',
    description: 'Find the maximum total value that fits within weight capacity cap, using each item at most once.',
    programmingLanguage: 'Python',
    difficulty: 'Extreme',
    orderIndex: 8,
    topic: 'Advanced Dynamic Programming',
    sampleInput: 'weights = [1, 3, 4], values = [15, 20, 30], cap = 4',
    starterCode: `def knapsack(weights, values, cap):\n    dp = [0] * (cap + 1)\n    for i in range(len(weights)):\n        for w in range(weights[i], cap + 1):\n            dp[w] = max(dp[w], dp[w - weights[i]] + values[i])\n    return dp[cap]\n\nprint(knapsack([1, 3, 4], [15, 20, 30], 4))`,
    buggyExampleCode: `def knapsack(weights, values, cap):\n    dp = [0] * (cap + 1)\n    for i in range(len(weights)):\n        for w in range(weights[i], cap + 1):\n            dp[w] = max(dp[w], dp[w - weights[i]] + values[i])\n    return dp[cap]`,
    defaultErrorText: 'Output returns 60 (reusing weight 1 four times) instead of 35.',
    expectedBehavior: 'knapsack([1, 3, 4], [15, 20, 30], 4) returns 35 (items 1 and 3).',
    expectedOutput: '35',
    testCases: [
      {
        id: 'tc-ext-8a',
        description: '0/1 Knapsack uses each item once -> 35',
        assertionCode: 'assert knapsack([1, 3, 4], [15, 20, 30], 4) == 35',
      },
      {
        id: 'tc-ext-8b',
        description: 'Zero capacity -> 0',
        assertionCode: 'assert knapsack([2, 3], [10, 20], 0) == 0',
      },
    ],
    createdBy: 'system',
    createdAt: '2026-12-01T10:37:00.000Z',
  },
];

const SEED_MATERIALS: LearningMaterial[] = [
  {
    materialId: 'mat-index-bounds',
    title: 'Zero-Based List Indexing & Off-By-One Boundaries',
    description: 'Visual guide to why a list of length N has valid indices 0 through N - 1, and how loops avoid IndexError.',
    materialType: 'notes',
    fileURL: '',
    contentBody:
      'In Python, a list of length N uses indices 0, 1, ..., N - 1. When a loop accesses numbers[i + 1], the highest safe value of i is N - 2.',
    programmingLanguage: 'Python',
    topic: 'Basic Lists',
    uploadedBy: 'system',
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    materialId: 'mat-range-semantics',
    title: 'Understanding Python range(start, stop)',
    description: 'Tutorial covering half-open intervals in Python range() and common off-by-one mistakes in loops.',
    materialType: 'tutorial',
    fileURL: '',
    contentBody:
      'Python range(start, stop) includes start and excludes stop. To include 10 when starting at 1, write range(1, 11).',
    programmingLanguage: 'Python',
    topic: 'Simple Loops',
    uploadedBy: 'system',
    createdAt: '2026-12-01T09:15:00.000Z',
  },
  {
    materialId: 'mat-dict-get',
    title: 'Safe Dictionary Lookups with .get() and Membership Checks',
    description: 'Example patterns for avoiding KeyError when counting characters or items in Python dictionaries.',
    materialType: 'example',
    fileURL: '',
    contentBody:
      'Before incrementing counts[key], check `if key in counts:` or read the existing value with `counts.get(key, 0) + 1`.',
    programmingLanguage: 'Python',
    topic: 'Strings & Dictionaries',
    uploadedBy: 'system',
    createdAt: '2026-12-01T09:30:00.000Z',
  },
  {
    materialId: 'mat-graphs-dp',
    title: 'BFS Visited Sets & Dynamic Programming State Transitions',
    description: 'Reference checklist for avoiding cyclic infinite loops in BFS and verifying DP base cases.',
    materialType: 'notes',
    fileURL: '',
    contentBody:
      'Always mark graph nodes visited in BFS, and iterate capacity backwards in 1D 0/1 Knapsack DP so items are never reused.',
    programmingLanguage: 'Python',
    topic: 'Dynamic Programming',
    uploadedBy: 'system',
    createdAt: '2026-12-01T09:45:00.000Z',
  },
];

const DEFAULT_SETTINGS: PlatformSettings = {
  strictNoAnswerMode: true,
  sandboxExecutionEnabled: true,
  maxHintLevel: 4,
  supportedLanguages: ['Python', 'Java', 'C', 'C++', 'JavaScript'],
};

function normalizeUserRecord(u: User): User {
  const level = normalizeSkillLevel(u.programmingLevel);
  return {
    ...u,
    programmingLevel: level,
    unlockedLevels: [...DIFFICULTY_LEVELS],
    assignedQuestionIds: Array.isArray(u.assignedQuestionIds) ? u.assignedQuestionIds : [],
  };
}

function normalizeQuestionRecord(q: Question): Question {
  return {
    ...q,
    difficulty: normalizeSkillLevel(q.difficulty),
    orderIndex: q.orderIndex ?? 99,
  };
}

class ThinkCodeDatabase {
  private mongoDb: Db | null = null;
  private mongoClient: MongoClient | null = null;
  private store: ThinkCodeStoreSchema = {
    users: [],
    questions: [],
    sessions: [],
    diagnosis: [],
    dialogueTurns: [],
    attempts: [],
    learningRecords: [],
    learningMaterials: [],
    platformSettings: [DEFAULT_SETTINGS],
  };
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    const mongoUri = process.env.MONGODB_URI?.trim();
    if (mongoUri) {
      try {
        this.mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 4000 });
        await this.mongoClient.connect();
        this.mongoDb = this.mongoClient.db('thinkcode');
        await this.seedMongoIfEmpty();
        this.initialized = true;
        console.log('[DB] Connected to MongoDB (thinkcode)');
        return;
      } catch (err) {
        console.warn('[DB] MongoDB connection failed, falling back to local file-backed collection engine:', (err as Error).message);
        this.mongoDb = null;
      }
    }

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ThinkCodeStoreSchema>;
        const rawQuestions = (parsed.questions ?? []).map(normalizeQuestionRecord);
        const rawIds = new Set(rawQuestions.map((q) => q.questionId));
        const hasSimplifiedCurriculum = rawIds.has('q-beg-1-hello-world');
        const seedById = new Map(SEED_QUESTIONS.map((sq) => [sq.questionId, sq]));
        const legacySeedIds = new Set([
          'q-beg-1-print-10',
          'q-beg-2-sum-two',
          'q-beg-3-even-odd',
          'q-beg-4-largest-three',
          'q-list-index-1',
          'q-med-1-second-largest',
          'q-med-2-palindrome',
          'q-med-3-duplicates',
          'q-binary-search-mid',
          'q-dict-key-count',
          'q-adv-1-balanced-parens',
          'q-adv-2-linked-cycle',
          'q-adv-3-bfs-shortest',
          'q-adv-4-coin-change',
          'q-adv-5-lis',
          'q-ext-1-nqueens',
          'q-ext-2-dijkstra',
          'q-ext-3-tsp',
          'q-ext-4-scc',
          'q-ext-5-min-cost-path',
          'q-off-by-one-sum',
          'q-neighbor-diff',
          'q-recursion-factorial',
        ]);
        const mergedQuestions = hasSimplifiedCurriculum
          ? [
              ...rawQuestions,
              ...SEED_QUESTIONS.filter((sq) => !rawIds.has(sq.questionId)),
            ]
          : [
              ...SEED_QUESTIONS,
              ...rawQuestions.filter((q) => !legacySeedIds.has(q.questionId) && !seedById.has(q.questionId)),
            ];

        const loadedSettings = parsed.platformSettings?.length ? parsed.platformSettings : [{ ...DEFAULT_SETTINGS }];
        const mergedLangs = Array.from(
          new Set([...DEFAULT_SETTINGS.supportedLanguages, ...(loadedSettings[0]?.supportedLanguages ?? [])])
        );
        loadedSettings[0] = { ...DEFAULT_SETTINGS, ...loadedSettings[0], supportedLanguages: mergedLangs };

        this.store = {
          users: (parsed.users ?? []).map(normalizeUserRecord),
          questions: mergedQuestions.length ? mergedQuestions : [...SEED_QUESTIONS],
          sessions: parsed.sessions ?? [],
          diagnosis: parsed.diagnosis ?? [],
          dialogueTurns: parsed.dialogueTurns ?? [],
          attempts: parsed.attempts ?? [],
          learningRecords: parsed.learningRecords ?? [],
          learningMaterials: parsed.learningMaterials?.length ? parsed.learningMaterials : [...SEED_MATERIALS],
          platformSettings: loadedSettings,
        };
        this.persistFileStore();
      } catch {
        this.seedFileStore();
      }
    } else {
      this.seedFileStore();
    }

    this.initialized = true;
  }

  private seedFileStore(): void {
    this.store = {
      users: [],
      questions: [...SEED_QUESTIONS],
      sessions: [],
      diagnosis: [],
      dialogueTurns: [],
      attempts: [],
      learningRecords: [],
      learningMaterials: [...SEED_MATERIALS],
      platformSettings: [{ ...DEFAULT_SETTINGS }],
    };
    this.persistFileStore();
  }

  private async seedMongoIfEmpty(): Promise<void> {
    if (!this.mongoDb) return;
    const qCount = await this.mongoDb.collection('questions').countDocuments();
    if (qCount === 0) {
      await this.mongoDb.collection('questions').insertMany(SEED_QUESTIONS);
    }
    const mCount = await this.mongoDb.collection('learningMaterials').countDocuments();
    if (mCount === 0) {
      await this.mongoDb.collection('learningMaterials').insertMany(SEED_MATERIALS);
    }
    const sCount = await this.mongoDb.collection('platformSettings').countDocuments();
    if (sCount === 0) {
      await this.mongoDb.collection('platformSettings').insertOne(DEFAULT_SETTINGS);
    }
  }

  private persistFileStore(): void {
    if (this.mongoDb) return;
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.store, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  public getStorageEngineName(): string {
    return this.mongoDb ? 'MongoDB' : 'ThinkCode Collection Store (data/thinkcode-db.json)';
  }

  // ---- Users ----
  async findUserByEmail(email: string): Promise<User | null> {
    const norm = email.trim().toLowerCase();
    if (this.mongoDb) {
      const u = await this.mongoDb.collection<User>('users').findOne({ email: norm });
      return u ? normalizeUserRecord(u) : null;
    }
    const u = this.store.users.find((x) => x.email.toLowerCase() === norm);
    return u ? normalizeUserRecord(u) : null;
  }

  async findUserById(userId: string): Promise<User | null> {
    if (this.mongoDb) {
      const u = await this.mongoDb.collection<User>('users').findOne({ userId });
      return u ? normalizeUserRecord(u) : null;
    }
    const u = this.store.users.find((x) => x.userId === userId);
    return u ? normalizeUserRecord(u) : null;
  }

  async listUsers(): Promise<User[]> {
    if (this.mongoDb) {
      const list = await this.mongoDb.collection<User>('users').find().sort({ createdAt: -1 }).toArray();
      return list.map(normalizeUserRecord);
    }
    return [...this.store.users].map(normalizeUserRecord).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async hasAdminUser(): Promise<boolean> {
    if (this.mongoDb) {
      const count = await this.mongoDb.collection<User>('users').countDocuments({ role: 'admin' });
      return count > 0;
    }
    return this.store.users.some((u) => u.role === 'admin');
  }

  async createUser(user: User): Promise<User> {
    const normalized = normalizeUserRecord({ ...user, email: user.email.trim().toLowerCase() });
    if (this.mongoDb) {
      await this.mongoDb.collection<User>('users').insertOne(normalized);
      return normalized;
    }
    this.store.users.push(normalized);
    this.persistFileStore();
    return normalized;
  }

  async updateUser(userId: string, patch: Partial<User>): Promise<User | null> {
    if (this.mongoDb) {
      await this.mongoDb.collection<User>('users').updateOne({ userId }, { $set: patch });
      return await this.findUserById(userId);
    }
    const idx = this.store.users.findIndex((u) => u.userId === userId);
    if (idx === -1) return null;
    this.store.users[idx] = normalizeUserRecord({ ...this.store.users[idx], ...patch });
    this.persistFileStore();
    return this.store.users[idx];
  }

  // ---- Questions (ordered strictly by difficulty level then orderIndex) ----
  async listQuestions(): Promise<Question[]> {
    const rawList = this.mongoDb
      ? await this.mongoDb.collection<Question>('questions').find().toArray()
      : [...this.store.questions];

    return rawList
      .map(normalizeQuestionRecord)
      .sort((a, b) => {
        const diffDelta = DIFFICULTY_LEVELS.indexOf(a.difficulty) - DIFFICULTY_LEVELS.indexOf(b.difficulty);
        if (diffDelta !== 0) return diffDelta;
        return (a.orderIndex ?? 99) - (b.orderIndex ?? 99);
      });
  }

  async getQuestionById(questionId: string): Promise<Question | null> {
    if (this.mongoDb) {
      const q = await this.mongoDb.collection<Question>('questions').findOne({ questionId });
      return q ? normalizeQuestionRecord(q) : null;
    }
    const q = this.store.questions.find((x) => x.questionId === questionId);
    return q ? normalizeQuestionRecord(q) : null;
  }

  async createQuestion(q: Question): Promise<Question> {
    const norm = normalizeQuestionRecord(q);
    if (this.mongoDb) {
      await this.mongoDb.collection<Question>('questions').insertOne(norm);
      return norm;
    }
    this.store.questions.push(norm);
    this.persistFileStore();
    return norm;
  }

  async updateQuestion(questionId: string, patch: Partial<Question>): Promise<Question | null> {
    if (this.mongoDb) {
      await this.mongoDb.collection<Question>('questions').updateOne({ questionId }, { $set: patch });
      return await this.getQuestionById(questionId);
    }
    const idx = this.store.questions.findIndex((q) => q.questionId === questionId);
    if (idx === -1) return null;
    this.store.questions[idx] = normalizeQuestionRecord({ ...this.store.questions[idx], ...patch });
    this.persistFileStore();
    return this.store.questions[idx];
  }

  async deleteQuestion(questionId: string): Promise<boolean> {
    if (this.mongoDb) {
      const res = await this.mongoDb.collection<Question>('questions').deleteOne({ questionId });
      return res.deletedCount > 0;
    }
    const before = this.store.questions.length;
    this.store.questions = this.store.questions.filter((q) => q.questionId !== questionId);
    this.persistFileStore();
    return this.store.questions.length < before;
  }

  // ---- Sessions, Diagnosis, DialogueTurns, Attempts ----
  async listSessions(learnerId?: string): Promise<DebuggingSession[]> {
    if (this.mongoDb) {
      const filter = learnerId ? { learnerId } : {};
      return await this.mongoDb.collection<DebuggingSession>('sessions').find(filter).sort({ startedAt: -1 }).toArray();
    }
    const list = learnerId
      ? this.store.sessions.filter((s) => s.learnerId === learnerId)
      : this.store.sessions;
    return [...list].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async getSessionById(sessionId: string): Promise<DebuggingSession | null> {
    if (this.mongoDb) {
      return (await this.mongoDb.collection<DebuggingSession>('sessions').findOne({ sessionId })) ?? null;
    }
    return this.store.sessions.find((s) => s.sessionId === sessionId) ?? null;
  }

  async createSession(session: DebuggingSession): Promise<DebuggingSession> {
    if (this.mongoDb) {
      await this.mongoDb.collection<DebuggingSession>('sessions').insertOne(session);
      return session;
    }
    this.store.sessions.unshift(session);
    this.persistFileStore();
    return session;
  }

  async updateSession(sessionId: string, patch: Partial<DebuggingSession>): Promise<DebuggingSession | null> {
    if (this.mongoDb) {
      await this.mongoDb.collection<DebuggingSession>('sessions').updateOne({ sessionId }, { $set: patch });
      return await this.getSessionById(sessionId);
    }
    const idx = this.store.sessions.findIndex((s) => s.sessionId === sessionId);
    if (idx === -1) return null;
    this.store.sessions[idx] = { ...this.store.sessions[idx], ...patch };
    this.persistFileStore();
    return this.store.sessions[idx];
  }

  async saveDiagnosis(diag: Diagnosis): Promise<Diagnosis> {
    if (this.mongoDb) {
      await this.mongoDb.collection<Diagnosis>('diagnosis').insertOne(diag);
      return diag;
    }
    this.store.diagnosis.push(diag);
    this.persistFileStore();
    return diag;
  }

  async getDiagnosisBySession(sessionId: string): Promise<Diagnosis | null> {
    if (this.mongoDb) {
      return (await this.mongoDb.collection<Diagnosis>('diagnosis').findOne({ sessionId })) ?? null;
    }
    return this.store.diagnosis.find((d) => d.sessionId === sessionId) ?? null;
  }

  async listAllDiagnoses(): Promise<Diagnosis[]> {
    if (this.mongoDb) {
      return await this.mongoDb.collection<Diagnosis>('diagnosis').find().toArray();
    }
    return [...this.store.diagnosis];
  }

  async addDialogueTurn(turn: DialogueTurn): Promise<DialogueTurn> {
    if (this.mongoDb) {
      await this.mongoDb.collection<DialogueTurn>('dialogueTurns').insertOne(turn);
      return turn;
    }
    this.store.dialogueTurns.push(turn);
    this.persistFileStore();
    return turn;
  }

  async listDialogueTurns(sessionId: string): Promise<DialogueTurn[]> {
    if (this.mongoDb) {
      return await this.mongoDb.collection<DialogueTurn>('dialogueTurns').find({ sessionId }).sort({ createdAt: 1 }).toArray();
    }
    return this.store.dialogueTurns
      .filter((t) => t.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async addAttempt(attempt: Attempt): Promise<Attempt> {
    if (this.mongoDb) {
      await this.mongoDb.collection<Attempt>('attempts').insertOne(attempt);
      return attempt;
    }
    this.store.attempts.push(attempt);
    this.persistFileStore();
    return attempt;
  }

  async listAttempts(sessionId?: string): Promise<Attempt[]> {
    if (this.mongoDb) {
      const filter = sessionId ? { sessionId } : {};
      return await this.mongoDb.collection<Attempt>('attempts').find(filter).sort({ timestamp: 1 }).toArray();
    }
    const list = sessionId
      ? this.store.attempts.filter((a) => a.sessionId === sessionId)
      : this.store.attempts;
    return [...list].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  // ---- Learning Records ----
  async listLearningRecords(learnerId?: string): Promise<LearningRecord[]> {
    if (this.mongoDb) {
      const filter = learnerId ? { learnerId } : {};
      return await this.mongoDb.collection<LearningRecord>('learningRecords').find(filter).toArray();
    }
    return learnerId
      ? this.store.learningRecords.filter((r) => r.learnerId === learnerId)
      : [...this.store.learningRecords];
  }

  async upsertLearningRecord(
    learnerId: string,
    concept: string,
    mistakePattern: string,
    delta: { attemptsInc?: number; hintsInc?: number; resolved?: boolean; recommendedExerciseId?: string }
  ): Promise<LearningRecord> {
    const existingList = await this.listLearningRecords(learnerId);
    const existing = existingList.find((r) => r.concept.toLowerCase() === concept.toLowerCase());
    const now = new Date().toISOString();

    if (existing) {
      const attemptsCount = existing.attemptsCount + (delta.attemptsInc ?? 0);
      const hintsUsed = existing.hintsUsed + (delta.hintsInc ?? 0);
      const evidenceCount = existing.evidenceCount + (delta.resolved ? 1 : 0);
      const progress = delta.resolved
        ? Math.min(100, Math.max(existing.progress, evidenceCount >= 2 ? 100 : 60))
        : Math.max(existing.progress, 20);
      const mastered = evidenceCount >= 2;
      const updated: LearningRecord = {
        ...existing,
        mistakePattern: mistakePattern || existing.mistakePattern,
        attemptsCount,
        hintsUsed,
        evidenceCount,
        progress,
        mastered,
        recommendedExerciseId: delta.recommendedExerciseId ?? existing.recommendedExerciseId,
        updatedAt: now,
      };
      if (this.mongoDb) {
        await this.mongoDb
          .collection<LearningRecord>('learningRecords')
          .updateOne({ recordId: existing.recordId }, { $set: updated });
      } else {
        const idx = this.store.learningRecords.findIndex((r) => r.recordId === existing.recordId);
        if (idx !== -1) this.store.learningRecords[idx] = updated;
        this.persistFileStore();
      }
      return updated;
    }

    const created: LearningRecord = {
      recordId: `rec-${crypto.randomUUID().slice(0, 8)}`,
      learnerId,
      concept,
      mistakePattern,
      attemptsCount: delta.attemptsInc ?? 1,
      hintsUsed: delta.hintsInc ?? 0,
      evidenceCount: delta.resolved ? 1 : 0,
      progress: delta.resolved ? 60 : 20,
      mastered: false,
      recommendedExerciseId: delta.recommendedExerciseId,
      updatedAt: now,
    };
    if (this.mongoDb) {
      await this.mongoDb.collection<LearningRecord>('learningRecords').insertOne(created);
    } else {
      this.store.learningRecords.push(created);
      this.persistFileStore();
    }
    return created;
  }

  // ---- Learning Materials ----
  async listMaterials(): Promise<LearningMaterial[]> {
    if (this.mongoDb) {
      return await this.mongoDb.collection<LearningMaterial>('learningMaterials').find().sort({ createdAt: -1 }).toArray();
    }
    return [...this.store.learningMaterials].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createMaterial(material: LearningMaterial): Promise<LearningMaterial> {
    if (this.mongoDb) {
      await this.mongoDb.collection<LearningMaterial>('learningMaterials').insertOne(material);
      return material;
    }
    this.store.learningMaterials.unshift(material);
    this.persistFileStore();
    return material;
  }

  async deleteMaterial(materialId: string): Promise<boolean> {
    if (this.mongoDb) {
      const res = await this.mongoDb.collection<LearningMaterial>('learningMaterials').deleteOne({ materialId });
      return res.deletedCount > 0;
    }
    const before = this.store.learningMaterials.length;
    this.store.learningMaterials = this.store.learningMaterials.filter((m) => m.materialId !== materialId);
    this.persistFileStore();
    return this.store.learningMaterials.length < before;
  }

  // ---- Platform Settings ----
  async getSettings(): Promise<PlatformSettings> {
    if (this.mongoDb) {
      const doc = await this.mongoDb.collection<PlatformSettings>('platformSettings').findOne();
      return doc ?? DEFAULT_SETTINGS;
    }
    return this.store.platformSettings[0] ?? DEFAULT_SETTINGS;
  }

  async updateSettings(patch: Partial<PlatformSettings>): Promise<PlatformSettings> {
    const current = await this.getSettings();
    const next: PlatformSettings = { ...current, ...patch };
    if (this.mongoDb) {
      await this.mongoDb
        .collection<PlatformSettings>('platformSettings')
        .updateOne({}, { $set: next }, { upsert: true });
      return next;
    }
    this.store.platformSettings = [next];
    this.persistFileStore();
    return next;
  }
}

export const db = new ThinkCodeDatabase();
