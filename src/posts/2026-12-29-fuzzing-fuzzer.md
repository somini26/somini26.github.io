---
title: "Fuzzing과 Fuzzer에 대해 알아보자"
date: 2026-12-29
recordOrder: 37
categories: ["Bug Bounty", "블로그/기술문서"]
tags: ["Fuzzing", "Fuzzer", "AFL++", "Jackalope", "libFuzzer"]
description: "Fuzzing의 동작 원리와 종류를 살펴보고 AFL++, Jackalope, libFuzzer의 계측·실행 방식과 특징을 비교해 정리했습니다."
---

안녕하세요! somani입니다.

이번 글에서는 나이츠 프론티어 미션을 수행하며 공부한 Fuzzing과 다양한 Fuzzer에 대해 정리해 보았습니다.

앞으로 Fuzzing-101 실습과 AFL 코드 분석을 진행할 예정인데요. 바로 실습에 들어가기보다는 퍼징이 어떤 원리로 동작하는지, 여러 퍼저는 어떤 차이점이 있는지 먼저 알아보면 좋을 것 같았습니다.

이번 글에서는 퍼징의 기본 개념부터 AFL++, Jackalope, libFuzzer의 특징까지 살펴보겠습니다.

## Fuzzing이란?

프로그램을 개발할 때 정상적인 입력에 대해서는 잘 동작하는지 확인할 수 있지만, 사용자가 어떤 입력을 넣을지 모두 예상하기는 어렵습니다.

예를 들어 사용자 이름을 입력받는 프로그램이 있다고 가정해 보겠습니다.

일반적인 문자열이나 빈 문자열은 테스트해 볼 수 있지만, 수천 글자의 문자열이나 특수문자, 예상하지 못한 형식의 데이터까지 하나씩 직접 입력해 보기에는 한계가 있습니다.

이러한 문제를 해결하기 위한 소프트웨어 테스트 기법 중 하나가 바로 Fuzzing입니다.

**Fuzzing(퍼징)은** 프로그램에 다양한 입력 데이터를 반복적으로 전달하여 예상하지 못한 동작이나 오류를 발견하는 테스트 기법입니다.

일반적인 테스트가 개발자가 예상한 입력과 결과를 중심으로 이루어진다면, 퍼징은 개발자가 미처 고려하지 못한 입력까지 탐색할 수 있습니다.

이를 통해 프로그램의 비정상적인 종료, 메모리 접근 오류, 무한 루프 등을 발견할 수 있으며, 이러한 오류 중 일부는 보안 취약점으로 이어질 수 있습니다.

### Fuzzing과 Fuzzer의 차이

처음에는 두 단어가 비슷해서 헷갈릴 수 있는데, **Fuzzing은 테스트하는 방법이고 Fuzzer는 그 테스트를 자동으로 수행하는 도구**라는 차이가 있습니다.

- **Fuzzing**: 다양한 입력으로 프로그램의 오류를 탐색하는 테스트 기법 또는 과정
- **Fuzzer**: 테스트 입력을 만들고 대상 프로그램에 전달하는 등의 작업을 자동화하는 도구
- **Fuzz Target**: 퍼징의 대상이 되는 프로그램이나 함수

예를 들어 AFL++로 이미지 처리 프로그램을 테스트한다고 가정해 보겠습니다. AFL++는 Fuzzer이고, 이미지 처리 프로그램은 Fuzz Target입니다. AFL++가 이미지 파일을 변형해 프로그램에 반복적으로 전달하고 실행 결과를 확인하는 전체 과정이 Fuzzing에 해당합니다.

즉, **Fuzzing은 과정, Fuzzer는 도구**라고 이해하면 됩니다.

## Fuzzing의 동작 원리

퍼징이라고 하면 프로그램에 무작위 데이터를 계속 입력하는 방식이라고 생각할 수도 있습니다.

실제로 무작위 입력을 사용하는 방식도 존재하지만, 현대적인 퍼저 중에는 프로그램의 실행 결과를 바탕으로 다음 입력을 결정하는 것들도 있습니다.

이러한 동작 원리를 이해하기 위해 먼저 퍼징에서 사용되는 몇 가지 용어를 알아보겠습니다.

### Seed와 Corpus

Seed는 퍼징에 사용되는 초기 입력 데이터를 의미합니다.

이미지 처리 프로그램을 퍼징한다면 정상적인 이미지 파일을 초기 Seed로 사용할 수 있습니다.

이러한 입력 데이터들의 집합을 Corpus라고 합니다.

Corpus에는 처음 준비한 Seed뿐만 아니라 퍼징 과정에서 새롭게 발견한 유용한 입력도 추가될 수 있습니다.

이미지 처리 프로그램을 대상으로 한다면 빈 파일만 사용하는 것보다 다양한 형식과 특성을 가진 정상적인 이미지 파일을 준비하는 것이 더 많은 코드 영역을 탐색하는 데 도움이 될 수 있습니다.

### Mutation

Mutation은 기존 입력 데이터를 변형하는 과정입니다.

다음과 같은 문자열이 초기 입력으로 주어졌다고 가정해 보겠습니다.

```text
HELLO
```

퍼저는 해당 입력을 다음과 같이 변형할 수 있습니다.

```text
HELL
HE1LO
HELLOAAAA
HELLOHELLO
```

대표적인 입력 변형 방식으로는 비트 반전, 바이트 변경, 데이터 삽입 및 삭제 등이 있습니다.

좀 더 다양한 변형을 수행하기 위해 다음과 같은 방법도 활용됩니다.

| 변형 방식               | 설명                            |
| ------------------- | ----------------------------- |
| Bit Flip            | 특정 비트의 값을 반전                  |
| Arithmetic Mutation | 입력에 포함된 값을 증가시키거나 감소시킴        |
| Interesting Values  | 경계값 등 오류를 유발할 가능성이 있는 값을 사용   |
| Havoc               | 여러 가지 변형 연산을 무작위로 조합          |
| Splicing            | 서로 다른 입력의 일부를 결합              |
| Dictionary          | 데이터 형식이나 문법에 필요한 문자열 및 토큰을 활용 |

예를 들어 Dictionary에 `GET`, `POST`와 같은 문자열을 등록한다면 HTTP 메시지 형식과 관련된 입력을 만드는 데 활용할 수 있습니다.

입력의 특성을 고려하지 않고 무작위로 변형하는 것보다 대상 프로그램의 의미 있는 처리 영역까지 접근하기 쉬워질 수 있습니다.

### Code Coverage

Code Coverage는 프로그램의 코드 중 어느 부분이 실행되었는지를 나타내는 지표입니다.

다음과 같은 조건문이 있다고 가정해 보겠습니다.

```c
if (input == 10) {
    printf("A");
} else if (input == 20) {
    printf("B");
} else {
    printf("C");
}
```

입력값이 계속 10이라면 첫 번째 조건에 해당하는 코드만 실행됩니다.

반면 10, 20, 30과 같이 서로 다른 값을 입력하면 더 다양한 코드 영역을 실행할 수 있습니다.

커버리지 기반 퍼저는 이러한 실행 정보를 바탕으로 이전에 실행되지 않았던 부분을 탐색할 수 있습니다.

Coverage를 이해할 때 함께 알아두면 좋은 개념으로 Basic Block과 Edge가 있습니다.

**Basic Block**은 중간에 별도의 분기 없이 순차적으로 실행되는 명령어들의 묶음입니다.

**Edge**는 Basic Block과 Basic Block 사이의 제어 흐름을 의미합니다.

![A에서 B 또는 C로 분기한 뒤 B와 C 사이를 서로 오가거나 D로 종료할 수 있는 제어 흐름. 경로 A는 A, B, C, D를 순서대로 실행하고 경로 B는 A, C, B, D를 순서대로 실행한다.](/assets/images/fuzzing-block-edge-coverage.svg)

Block Coverage는 실행 중 한 번이라도 방문한 Basic Block의 집합을 기준으로 Coverage를 확인합니다. 반면 Edge Coverage는 실제로 이동한 출발 블록과 도착 블록의 쌍, 즉 실행된 Edge의 집합을 기준으로 확인합니다.

위 구조에서 다음과 같은 두 실행 경로를 생각해 볼 수 있습니다.

- 경로 A: A → B → C → D
- 경로 B: A → C → B → D

두 경로는 모두 A, B, C, D라는 동일한 Basic Block 집합을 실행하므로 Block Coverage만으로는 차이를 구분할 수 없습니다. 하지만 경로 A는 `A → B`, `B → C`, `C → D`를 지나고, 경로 B는 `A → C`, `C → B`, `B → D`를 지나므로 실행된 Edge의 집합은 서로 다릅니다.

이 구조는 B와 C가 서로를 가리키는 순환 구조를 이루고, 각 블록이 조건에 따라 D로 빠져나올 수 있으므로 실제 제어 흐름 그래프에서도 가능합니다. 다만 두 경로가 실제로 실행 가능하려면 각 분기 조건을 만족하는 입력이나 프로그램 상태가 존재해야 합니다.

Edge Coverage가 전체 실행 순서를 그대로 기록하는 Path Coverage는 아니지만, 이 예시처럼 Block Coverage가 같아도 실행된 연결이 다르면 두 실행을 구분할 수 있습니다. 이러한 차이 때문에 Edge Coverage는 퍼징에서 중요한 정보로 활용됩니다.

물론 Coverage가 높다고 해서 모든 오류를 발견했다는 의미는 아닙니다.

동일한 코드 블록이나 분기를 실행하더라도 입력값에 따라 서로 다른 오류가 발생할 수 있기 때문입니다.

### Instrumentation

그렇다면 퍼저는 프로그램의 어느 부분이 실행되었는지 어떻게 알 수 있을까요?

이때 사용되는 것이 Instrumentation(계측)입니다.

프로그램의 실행 정보를 수집하기 위해 컴파일 과정에서 관련 코드를 추가하거나, 바이너리가 실행되는 동안 동적으로 계측하는 방법 등이 존재합니다.

이를 통해 퍼저는 대상 프로그램의 실행 정보를 얻고, 새로운 코드 영역을 실행시키는 입력을 구분할 수 있습니다.

### Feedback

Feedback은 대상 프로그램을 실행한 후 얻은 정보를 의미합니다.

Code Coverage와 같은 정보를 Feedback으로 활용하는 퍼저는 새로운 실행 영역을 발견한 입력을 Corpus에 추가하고, 해당 입력을 다시 변형하여 테스트할 수 있습니다.

지금까지 알아본 개념을 연결하면 다음과 같은 흐름이 됩니다.

![Seed와 Corpus에서 입력을 선택하고 변형해 Fuzz Target을 실행한 뒤, 실행 정보와 오류를 확인하여 유용한 입력을 저장하고 다음 반복에 활용하는 흐름](/assets/images/fuzzing-feedback-loop.svg)

입력을 생성하고 테스트하는 과정에서 이전 실행 결과를 활용한다는 것이 Coverage-guided Fuzzing의 중요한 특징입니다.

## Fuzzing의 종류

퍼징의 종류를 조사하면서 알게 된 점은 하나의 기준으로만 분류하는 것이 아니라는 것입니다.

대상 프로그램의 내부 정보를 얼마나 활용하는지, 입력을 어떻게 생성하는지, 실행 결과를 다음 테스트에 활용하는지 등에 따라 여러 가지 방식으로 구분할 수 있습니다.

### 프로그램 내부 정보에 따른 분류

#### Black-box Fuzzing

Black-box Fuzzing은 프로그램의 내부 정보를 활용하지 않고 입력과 출력, 외부에서 관찰할 수 있는 동작을 중심으로 테스트하는 방식입니다.

대상 프로그램의 소스 코드가 없어도 적용할 수 있지만, 프로그램 내부의 어떤 부분이 실행되었는지 확인하기 어렵기 때문에 복잡한 실행 경로를 탐색하는 데 한계가 있을 수 있습니다.

#### Grey-box Fuzzing

Grey-box Fuzzing은 대상 프로그램 내부의 일부 정보를 활용합니다.

대표적으로 Coverage 정보를 사용하여 새로운 실행 영역에 도달한 입력을 찾고, 해당 입력을 다시 테스트에 활용하는 방식이 있습니다.

프로그램의 모든 실행 조건을 분석하지 않고도 실행 과정에서 얻은 정보를 활용할 수 있기 때문에 탐색 효율과 분석 비용 사이의 균형을 고려할 수 있습니다.

대표적인 도구로 AFL++가 있습니다.

#### White-box Fuzzing

White-box Fuzzing은 프로그램의 내부 구조나 실행 조건 등을 보다 적극적으로 분석하여 입력을 생성하는 방식입니다.

대표적인 기술로 Symbolic Execution(기호 실행)과 Concolic Execution(구체 실행과 기호 실행의 결합)이 있습니다.

특정 분기를 실행하기 위해 만족해야 하는 조건을 분석하고, 조건을 만족하는 입력을 계산할 수 있습니다.

복잡한 조건을 탐색하는 데 도움이 될 수 있지만 분석 과정에서 많은 시간과 연산 비용이 필요할 수 있습니다.

| 구분    | Black-box    | Grey-box      | White-box       |
| ----- | ------------ | ------------- | --------------- |
| 내부 정보 | 활용하지 않음      | 일부 활용         | 적극적으로 활용        |
| 주요 방식 | 외부 동작 확인     | 실행 피드백 활용     | 내부 구조와 실행 조건 분석 |
| 장점    | 적용이 비교적 간편함  | 탐색 효율과 비용의 균형 | 복잡한 조건 분석에 유리   |
| 단점    | 실행 경로 파악에 한계 | 계측 환경 필요 가능   | 높은 분석 비용        |

여기서 주의할 점은 소스 코드가 없다고 해서 무조건 Black-box Fuzzing에 해당하는 것은 아니라는 것입니다.

소스 코드가 없는 바이너리도 동적 계측으로 Coverage 정보를 수집한다면 Grey-box 방식으로 퍼징할 수 있습니다.

### 입력 데이터 생성 방식에 따른 분류

#### Mutation-based Fuzzing

Mutation-based Fuzzing은 기존 입력을 변형하여 새로운 테스트 입력을 만드는 방식입니다.

정상적인 이미지 파일을 준비한 후 특정 바이트를 변경하거나 일부 데이터를 삭제하는 것이 대표적인 예시입니다.

기존 입력을 활용할 수 있다는 장점이 있지만 복잡한 데이터 형식의 경우 단순 변형으로 인해 형식 검증을 통과하지 못하는 입력이 많이 생성될 수 있습니다.

#### Generation-based Fuzzing

Generation-based Fuzzing은 입력 데이터의 규칙이나 문법 등을 기반으로 새로운 데이터를 생성하는 방식입니다.

예를 들어 JSON 구조나 네트워크 프로토콜의 메시지 형식에 맞게 입력을 생성할 수 있습니다.

복잡한 데이터 형식을 사용하는 프로그램을 테스트하는 데 도움이 되지만, 데이터 구조를 이해하고 생성 규칙을 구성해야 한다는 단점이 있습니다.

| 구분       | Mutation-based   | Generation-based |
| -------- | ---------------- | ---------------- |
| 입력 생성 방식 | 기존 입력을 변형        | 규칙에 따라 생성        |
| 필요한 정보   | 초기 입력            | 데이터 구조 및 규칙      |
| 장점       | 비교적 간단하게 사용 가능   | 구조화된 입력 생성에 유리   |
| 단점       | 유효하지 않은 입력 생성 가능 | 생성 규칙 구성에 비용 발생  |

두 가지 방식을 결합하여 사용하는 것도 가능합니다.

### Feedback 활용 여부에 따른 분류

#### Feedback-free Fuzzing

프로그램의 실행 경로나 Coverage 등의 Feedback을 다음 입력 선택에 활용하지 않는 방식입니다.

프로그램의 내부 정보를 얻기 어려운 상황에서도 수행할 수 있지만 새로운 코드 영역에 도달한 입력을 우선적으로 활용하기는 어렵습니다.

#### Coverage-guided Fuzzing

Coverage 정보를 활용하여 새로운 실행 영역을 발견하는 입력을 찾아가는 방식입니다.

새로운 Coverage를 발견한 입력을 Corpus에 추가하고 다시 변형하면서 탐색을 이어갑니다.

AFL++, Jackalope, libFuzzer는 모두 Coverage 정보를 활용하는 퍼저입니다.

### 그 외 다양한 Fuzzing 방식

앞서 알아본 방식 외에도 퍼징의 목적이나 테스트 대상의 특성에 따라 다양한 접근 방법이 존재합니다.

| 종류                      | 특징                           |
| ----------------------- | ---------------------------- |
| Structure-aware Fuzzing | 입력 데이터의 구조를 고려하여 변형          |
| Grammar-based Fuzzing   | 정의된 문법을 기반으로 입력 생성           |
| Differential Fuzzing    | 동일한 입력에 대한 여러 구현의 결과를 비교     |
| Hybrid Fuzzing          | 퍼징과 기호 실행 등의 분석 기법을 결합       |
| Directed Fuzzing        | 특정 함수나 코드 영역에 도달하는 것을 목표로 탐색 |
| Stateful Fuzzing        | 이전 입력에 따른 상태 변화까지 고려         |
| Continuous Fuzzing      | 개발 과정에서 지속적으로 퍼징을 수행         |

퍼징은 분류 기준이 여러 가지이기 때문에 하나의 퍼저가 여러 방식의 특징을 동시에 가질 수 있습니다.

예를 들어 Coverage 정보를 활용하면서 데이터 구조를 고려하여 입력을 생성하거나, 특정 코드 영역을 목표로 탐색할 수도 있습니다.

## 퍼저의 실행 방식

퍼저마다 입력을 생성하는 방식뿐만 아니라 대상 프로그램을 실행하는 방식에도 차이가 있습니다.

### Out-of-process Fuzzing

퍼저와 대상 프로그램이 별도의 프로세스에서 실행되는 방식입니다.

대상 프로그램에서 Crash가 발생하더라도 별도로 실행되는 퍼저가 오류를 기록하고 테스트를 이어갈 수 있습니다.

다만 프로세스를 반복적으로 생성하고 초기화하는 과정에 비용이 발생할 수 있습니다.

### In-process Fuzzing

퍼저와 테스트 대상 코드가 동일한 프로세스 내에서 실행되는 방식입니다.

대상 함수를 반복적으로 호출하기 때문에 매번 프로세스를 새로 생성하는 비용을 줄일 수 있습니다.

대신 이전 테스트에서 변경된 변수나 객체 등이 다음 테스트에 영향을 주지 않도록 관리해야 합니다.

대표적인 In-process Fuzzer로 libFuzzer가 있습니다.

### Persistent Mode

Persistent Mode는 하나의 대상 프로세스에서 여러 입력을 반복적으로 처리하는 방식으로, 프로그램을 반복적으로 실행하는 비용을 줄이기 위해 사용됩니다.

여기서 Persistent Mode와 In-process Fuzzing을 구분할 필요가 있습니다.

Persistent Mode는 대상 프로세스를 재사용하는 실행 방식이며, 퍼저와 대상 코드가 반드시 동일한 프로세스에 존재한다는 의미는 아닙니다.

AFL++처럼 퍼저와 대상 프로그램을 별도로 실행하면서 Persistent Mode를 활용할 수도 있습니다.

## Fuzzing Harness

여러 퍼저를 알아보면 Harness라는 용어가 자주 등장합니다.

Fuzzing Harness는 퍼저가 생성한 입력을 대상 프로그램이나 함수에 전달하여 테스트하려는 코드가 실행되도록 연결해 주는 역할을 합니다.

예를 들어 이미지 처리 라이브러리 전체를 실행하는 대신 이미지 데이터를 파싱하는 함수에 직접 입력을 전달하여 테스트할 수 있습니다.

이때 퍼저의 입력을 파싱 함수에 전달하는 코드가 Harness에 해당합니다.

Harness를 작성할 때는 테스트하려는 기능뿐만 아니라 초기화 과정, 입력 형식, 메모리 해제 등을 고려해야 합니다.

좋은 퍼저를 사용하는 것도 중요하지만, 어떤 기능을 테스트할 수 있도록 Harness를 구성했는지도 퍼징 결과에 영향을 줄 수 있습니다.

## Fuzzing으로 발견할 수 있는 오류

퍼징을 통해 발견할 수 있는 대표적인 오류에는 다음과 같은 것들이 있습니다.

| 오류                       | 설명                            |
| ------------------------ | ----------------------------- |
| Buffer Overflow          | 버퍼의 크기를 초과하여 데이터를 기록하는 오류     |
| Out-of-bounds Read       | 허용된 메모리 범위 밖의 데이터를 읽는 오류      |
| Out-of-bounds Write      | 허용된 메모리 범위 밖에 데이터를 기록하는 오류    |
| Use-after-free           | 이미 해제된 메모리를 다시 사용하는 오류        |
| Integer Overflow         | 정수 자료형의 표현 범위를 벗어나는 연산        |
| Null Pointer Dereference | NULL 포인터가 가리키는 메모리에 접근하는 오류   |
| Memory Leak              | 사용이 끝난 메모리가 해제되지 않는 문제        |
| Hang                     | 프로그램이 응답하지 않거나 실행이 완료되지 않는 상태 |

이러한 오류가 발생한다고 해서 항상 프로그램이 종료되는 것은 아닙니다.

메모리 접근 오류가 발생했음에도 프로그램이 계속 실행될 수 있기 때문에 추가적인 오류 탐지 방법을 활용할 필요가 있습니다.

### Sanitizer

Sanitizer는 프로그램 실행 중 발생하는 특정 오류를 탐지하기 위한 도구입니다.

| Sanitizer | 주요 탐지 대상                    |
| --------- | --------------------------- |
| ASan      | 메모리 범위 밖 접근, Use-after-free |
| UBSan     | 부호 있는 정수 오버플로우 등 정의되지 않은 동작 |
| MSan      | 초기화되지 않은 메모리 사용             |
| TSan      | 스레드 사이의 데이터 경쟁              |
| LSan      | 메모리 누수                      |

Sanitizer를 퍼징과 함께 활용하면 프로그램이 비정상적으로 종료되는지만 확인했을 때 발견하기 어려운 오류도 탐지할 수 있습니다.

다만 Sanitizer마다 탐지할 수 있는 오류의 종류와 적용 조건이 다르며, 모든 메모리 오류나 프로그램 오류를 탐지하는 것은 아닙니다.

다음은 ASan이 탐지할 수 있는 메모리 접근 오류를 이해하기 위한 예제입니다.

```c
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *buffer = malloc(8);

    if (buffer == NULL) {
        return 1;
    }

    memcpy(buffer, "ABCDEFGHIJK", 11);

    free(buffer);
    return 0;
}
```

위 코드에서는 8바이트의 메모리를 할당하고 11바이트의 데이터를 복사합니다.

할당된 메모리 범위보다 많은 데이터를 기록하기 때문에 Heap Buffer Overflow가 발생합니다.

이러한 코드를 ASan과 함께 빌드하면 잘못된 메모리 접근을 탐지하는 데 도움이 됩니다.

```bash
clang -g -O0 -fsanitize=address example.c -o example
./example
```

위 코드는 Sanitizer의 역할을 설명하기 위한 학습용 예제입니다.

### Test Oracle

프로그램에 입력을 전달한 뒤 어떤 기준으로 오류가 발생했다고 판단할지도 중요합니다.

이러한 판단 기준을 Test Oracle이라고 합니다.

프로그램의 비정상적인 종료 여부, Sanitizer의 오류 보고, 예상 결과와 실제 결과의 차이, Assertion 실패 등을 기준으로 활용할 수 있습니다.

Differential Fuzzing에서는 동일한 입력에 대한 서로 다른 구현의 결과를 비교하여 예상하지 못한 차이가 발생하는지 확인할 수도 있습니다.

## Crash가 발생한 이후에는?

퍼징을 진행하면 Crash나 Hang을 발생시키는 입력을 발견할 수 있습니다.

하지만 Crash가 발생했다고 해서 바로 보안 취약점을 발견한 것은 아닙니다.

실제로는 발견한 입력으로 오류를 다시 발생시킬 수 있는지 확인하고, 어떤 코드에서 어떤 문제가 발생했는지 분석하는 과정이 필요합니다.

### Crash Reproduction

오류를 발생시킨 입력을 다시 대상 프로그램에 전달하여 동일한 문제가 재현되는지 확인하는 과정입니다.

일부 오류는 프로그램의 상태나 실행 환경에 따라 재현되지 않을 수도 있습니다.

### Crash Minimization

Crash를 발생시키는 원본 입력에는 실제 오류 발생과 관련 없는 데이터가 포함되어 있을 수 있습니다.

불필요한 데이터를 줄이면서도 오류가 계속 발생하도록 입력을 최소화하면 원인 분석이 쉬워집니다.

### Crash Deduplication

서로 다른 입력에서 발생한 여러 Crash가 실제로는 동일한 원인으로 발생했을 수도 있습니다.

이러한 중복 오류를 구분하는 과정을 Deduplication이라고 합니다.

관련 실행 정보나 오류가 발생한 위치, 호출 스택 등을 활용하여 분류할 수 있지만 실제 원인이 동일한지는 추가 분석이 필요할 수 있습니다.

이후 디버거 등의 도구를 활용하여 오류의 근본 원인을 분석하고 보안에 영향을 미치는지 판단합니다.

## 다양한 Fuzzer

지금까지 퍼징의 기본 개념과 여러 가지 방식에 대해 알아보았습니다.

이제 실제로 사용되는 퍼저 중 AFL++, Jackalope, libFuzzer를 살펴보겠습니다.

### AFL++

AFL++는 American Fuzzy Lop(AFL)을 기반으로 발전한 오픈소스 퍼저입니다.

기존 AFL의 Coverage-guided Fuzzing 방식을 기반으로 다양한 계측 방식과 실행 최적화 기능 등을 제공하고 있습니다.

#### 동작 원리

AFL++는 Corpus에 포함된 입력을 선택하고 변형한 뒤 대상 프로그램을 실행합니다.

새로운 Coverage 특성을 발견한 입력은 다시 탐색에 활용하며, Crash나 Hang을 발생시킨 입력도 별도로 저장할 수 있습니다.

`afl-fuzz`는 실제 퍼징을 수행하는 도구이며, `afl-cc`는 컴파일 과정에서 계측을 적용하는 데 활용할 수 있습니다.

#### Forkserver

AFL++에서 사용되는 대표적인 실행 최적화 방식입니다.

대상 프로그램의 초기화 과정 중 적절한 시점에서 프로세스를 복제함으로써 입력마다 전체 초기화 과정을 반복하는 비용을 줄일 수 있습니다.

#### Persistent Mode

앞에서 살펴본 Persistent Mode도 AFL++에서 활용할 수 있습니다.

하나의 대상 프로세스에서 여러 입력을 반복적으로 처리하여 실행 속도를 개선하는 데 도움이 됩니다.

이때 이전 입력의 처리 상태가 다음 입력에 영향을 주지 않도록 주의해야 합니다.

#### QEMU Mode와 FRIDA Mode

소스 코드가 없는 프로그램에서는 일반적인 컴파일 기반 계측을 적용하기 어렵습니다.

AFL++는 이러한 바이너리 대상 퍼징에 활용할 수 있도록 QEMU Mode와 FRIDA Mode 등의 기능을 제공합니다.

QEMU Mode는 동적 바이너리 변환을 기반으로 실행 정보를 수집하며, FRIDA Mode는 Frida 기반 동적 계측을 활용합니다.

대상 프로그램과 지원 환경에 따라 소스 코드가 없는 바이너리에서도 Coverage-guided Fuzzing을 수행할 수 있습니다.

#### CmpLog

프로그램에는 특정 문자열이나 값이 일치해야 실행되는 코드가 존재합니다.

예를 들어 특정 문자열을 입력해야만 조건문 내부의 코드가 실행되는 경우, 단순한 무작위 변형만으로 조건을 만족시키는 것은 어려울 수 있습니다.

CmpLog는 비교 연산에서 사용되는 값의 정보를 활용하여 이러한 조건을 만족하는 입력의 탐색을 돕는 기능입니다.

#### AFL++ 사용 예시

AFL++의 사용 과정을 이해하기 위해 간단한 테스트 프로그램을 살펴보겠습니다.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char buffer[16];

    size_t size = fread(
        buffer,
        1,
        sizeof(buffer),
        stdin
    );

    if (size >= 4 &&
        memcmp(buffer, "FUZZ", 4) == 0) {
        abort();
    }

    return 0;
}
```

위 프로그램은 입력의 처음 4바이트가 `FUZZ`와 일치할 경우 `abort()`를 호출합니다.

실제 메모리 취약점이 존재하는 코드는 아니며, 특정 입력에 의해 프로그램이 비정상적으로 종료되는 상황을 이해하기 위한 예제입니다.

AFL++가 설치된 환경이라면 다음과 같은 방식으로 퍼징을 구성할 수 있습니다.

```bash
afl-cc target.c -o target

mkdir seeds

printf 'FUZ0' > seeds/input

afl-fuzz -i seeds -o findings -- ./target
```

각 옵션의 의미는 다음과 같습니다.

- `-i`: 초기 입력이 저장된 디렉터리
- `-o`: 퍼징 결과를 저장할 디렉터리
- `--`: 이후 인자가 대상 프로그램에 해당함을 나타냄
- `./target`: 퍼징을 수행할 대상 프로그램

이후 Crash를 유발한 입력이 존재한다면 `afl-tmin`을 활용하여 입력을 최소화할 수도 있습니다.

단, 최소화 이후에도 동일한 오류가 재현되는지 직접 확인해야 합니다.

#### AFL++의 특징

AFL++는 여러 계측 방식과 실행 최적화 기능을 제공해 다양한 프로그램을 대상으로 퍼징을 진행할 수 있습니다.

반면 대상 프로그램의 구조와 실행 환경에 따라 적절한 계측 방식을 선택해야 하기 때문에 처음 사용한다면 알아두어야 할 내용이 많은 편입니다.

앞으로 Fuzzing-101 실습을 진행하면서 이번에 알아본 기능들이 실제로 어떻게 활용되는지 확인해 보고 싶습니다.

### Jackalope

Jackalope는 Google Project Zero에서 공개한 Coverage-guided Fuzzer입니다.

소스 코드가 없는 바이너리를 대상으로 활용할 수 있으며 Windows, macOS, Linux, Android 등의 환경을 지원합니다.

다만 실제 사용 가능 여부는 대상의 아키텍처와 실행 환경도 함께 고려해야 합니다.

#### TinyInst

Jackalope는 기본적인 바이너리 계측에 TinyInst를 활용합니다.

TinyInst는 바이너리의 실행 정보를 얻기 위한 경량 동적 계측 라이브러리입니다.

이를 통해 소스 코드가 공개되지 않은 프로그램에서도 Coverage 정보를 수집하고 퍼징에 활용할 수 있습니다.

#### Mutator와 Sample Delivery

Mutator는 기존 입력을 변형하여 새로운 테스트 입력을 생성하는 구성 요소입니다.

Sample Delivery는 생성한 입력을 대상 프로그램에 전달하는 방식을 의미합니다.

Jackalope는 파일이나 공유 메모리 등의 입력 전달 방식을 제공하며, 필요한 경우 대상의 특성에 맞게 구성 요소를 변경할 수 있습니다.

#### Jackalope의 특징

Jackalope의 특징 중 하나는 입력 변형, 데이터 전달, 계측 등의 구성 요소를 사용자 정의할 수 있도록 설계되어 있다는 것입니다.

다양한 바이너리를 대상으로 퍼징할 때 대상에 맞게 퍼징 방식을 구성할 수 있다는 장점이 있습니다.

반면 대상 바이너리의 구조와 실행 환경을 이해해야 하며, 필요한 경우 계측 영역이나 입력 전달 방식을 별도로 설정해야 합니다.

### libFuzzer

libFuzzer는 LLVM에서 제공하는 In-process 방식의 Coverage-guided Fuzzing Engine입니다.

일반적인 libFuzzer 사용 방식에서는 퍼저와 대상 코드가 동일한 프로세스 안에서 실행됩니다.

#### LLVMFuzzerTestOneInput

libFuzzer에서 핵심적으로 등장하는 함수가 `LLVMFuzzerTestOneInput`입니다.

```cpp
extern "C" int LLVMFuzzerTestOneInput(
    const uint8_t *Data,
    size_t Size
);
```

Data는 퍼저가 생성한 입력 데이터이고, Size는 입력 데이터의 크기입니다.

이 함수를 구현하여 퍼저가 생성한 입력을 테스트하려는 함수에 전달할 수 있습니다.

```cpp
#include <cstddef>
#include <cstdint>

static void processInput(
    const uint8_t *data,
    size_t size
) {
    if (size > 0 && data[0] == 'A') {
        // 입력값에 따른 데이터 처리
    }
}

extern "C" int LLVMFuzzerTestOneInput(
    const uint8_t *Data,
    size_t Size
) {
    processInput(Data, Size);
    return 0;
}
```

libFuzzer는 생성한 입력을 `LLVMFuzzerTestOneInput`에 전달하고, 해당 함수는 다시 테스트 대상인 `processInput`을 호출합니다.

위 코드는 Harness의 기본 구조를 이해하기 위한 예시이며, 실제 오류를 탐지하기 위한 프로그램은 아닙니다.

#### SanitizerCoverage

libFuzzer는 LLVM의 SanitizerCoverage 계측을 활용하여 대상 코드의 실행 정보를 수집합니다.

이러한 정보를 바탕으로 새로운 코드 영역에 도달하는 입력을 탐색합니다.

또한 ASan이나 UBSan 등의 Sanitizer와 함께 활용하여 프로그램의 오류를 탐지할 수 있습니다.

#### libFuzzer의 특징

libFuzzer는 동일한 프로세스에서 대상 함수를 반복적으로 호출하기 때문에 특정 라이브러리나 함수 단위의 퍼징에 적합합니다.

반면 테스트하려는 기능을 직접 호출할 수 있도록 Harness를 구성하고 대상 코드를 빌드할 수 있는 환경이 필요합니다.

이전 실행에서 변경된 프로그램 상태가 다음 실행에 영향을 주지 않도록 관리해야 한다는 점도 중요합니다.

## Google Fuzzing과 OSS-Fuzz

퍼징 관련 자료를 찾아보면서 Google Fuzzing과 OSS-Fuzz도 함께 알아보았습니다.

Google의 `google/fuzzing` 저장소는 퍼징 관련 튜토리얼, 학습 자료, 예제 등을 모아둔 저장소입니다.

AFL++나 Jackalope처럼 하나의 퍼징 엔진을 의미하지는 않습니다.

해당 저장소는 2025년 12월 27일 보관 처리되어 현재는 읽기 전용으로 제공됩니다.

OSS-Fuzz는 여러 퍼징 엔진과 실행 인프라를 활용하여 오픈소스 프로젝트에 지속적인 퍼징 테스트를 제공하는 서비스입니다.

- AFL++, Jackalope, libFuzzer: 퍼징을 수행하는 도구 또는 엔진
- Google Fuzzing: 퍼징 관련 학습 자료 저장소
- OSS-Fuzz: 지속적인 퍼징을 지원하는 서비스 및 인프라

## AFL++, Jackalope, libFuzzer 비교

각각의 퍼저를 조사해 보니 입력을 변형하고 Coverage 정보를 활용한다는 공통점이 있었지만, 대상 프로그램의 계측 방식과 실행 구조에서 차이가 있었습니다.

| 비교 항목      | AFL++                 | Jackalope                        | libFuzzer              |
| ---------- | --------------------- | -------------------------------- | ---------------------- |
| 주요 대상      | 프로그램 및 라이브러리          | 바이너리 프로그램                        | 함수 및 라이브러리             |
| 퍼징 방식      | Coverage-guided       | Coverage-guided                  | Coverage-guided        |
| 내부 정보 활용   | Grey-box              | 계측 기반 Grey-box                   | Grey-box               |
| 소스 코드      | 일부 모드에서 불필요           | 필수 아님                            | 일반적으로 소스 및 빌드 환경 활용    |
| 계측 방식      | 컴파일 기반, QEMU, FRIDA 등 | TinyInst 등                       | LLVM SanitizerCoverage |
| 일반적인 실행 구조 | Out-of-process        | Out-of-process                   | In-process             |
| 입력 변형      | Mutation 중심           | 사용자 정의 가능                        | Mutation 및 사용자 정의 가능   |
| Harness    | 대상에 따라 필요             | 대상에 따라 필요                        | 일반적으로 필요               |
| 주요 환경      | Linux 중심, 모드별 상이      | Windows, macOS, Linux, Android 등 | LLVM/Clang 빌드 환경       |
| 특징         | 다양한 계측 및 최적화 기능       | 바이너리 계측 및 확장성                    | 함수 단위 반복 실행            |

소스 코드를 확보할 수 있는 C/C++ 프로그램을 테스트하려는 경우 AFL++를 고려할 수 있습니다.

반면 라이브러리의 특정 함수를 집중적으로 테스트하려는 경우에는 libFuzzer가 적합할 수 있으며, 소스 코드가 없는 바이너리라면 Jackalope나 AFL++의 바이너리 계측 방식을 고려할 수 있습니다.

### 장단점 비교

| Fuzzer    | 장점                               | 단점                    |
| --------- | -------------------------------- | --------------------- |
| AFL++     | 다양한 계측 방식과 최적화 기능                | 대상에 맞는 환경 및 옵션 설정 필요  |
| Jackalope | 소스 없는 바이너리 분석과 구성 요소 확장에 유리      | 대상 바이너리의 동작 구조 이해 필요  |
| libFuzzer | 함수 단위의 반복 실행 및 LLVM 도구와 연계하기 편리함 | Harness 작성 및 빌드 환경 필요 |

처음 퍼징을 공부하는 입장에서는 각 도구의 모든 기능을 한 번에 익히기보다는 간단한 프로그램을 대상으로 기본적인 동작부터 이해하는 것이 좋을 것 같습니다.

하나의 퍼저가 모든 상황에서 가장 효율적인 것은 아니기 때문에 분석 대상과 테스트 목적에 맞는 도구를 선택하는 것이 중요합니다.

## Fuzzing의 한계

퍼징은 개발자가 예상하지 못한 입력에 의해 발생하는 오류를 발견하는 데 도움이 되지만, 모든 취약점을 탐지할 수 있는 것은 아닙니다.

복잡한 조건을 만족해야 실행되는 코드 영역은 탐색하기 어려울 수 있으며, 높은 Coverage를 확보했다고 해서 모든 입력 조합을 테스트했다는 의미도 아닙니다.

또한 접근 권한 검증 오류나 비즈니스 로직 오류와 같이 프로그램이 정상적으로 실행되는 상황에서도 발생할 수 있는 문제는 단순한 Crash 탐지만으로 발견하기 어렵습니다.

퍼징을 통해 오류를 발견한 이후에는 재현과 원인 분석을 통해 실제 보안에 영향을 미치는지 확인해야 합니다.

따라서 퍼징과 함께 정적 분석, 코드 리뷰, 디버깅 등의 다른 분석 방법을 활용하는 것도 중요합니다.

## 마무리

이번 미션을 통해 퍼징의 동작 원리와 종류, 그리고 AFL++, Jackalope, libFuzzer의 차이점에 대해 알아보았습니다.

퍼저마다 입력을 생성하고 실행 정보를 수집하는 방식이 다르다는 점도 흥미로웠는데요. 특히 소스 코드가 없는 바이너리에서도 동적 계측을 활용하여 Coverage 정보를 얻을 수 있다는 점이 인상 깊었습니다.

아직 이론적인 내용을 중심으로 알아본 만큼, 다음에는 Fuzzing-101 실습을 통해 입력이 변형되는 과정과 Crash를 발견하고 분석하는 과정을 직접 확인해 보려고 합니다.

이후 AFL 코드 분석과 Fuzzing-101 후속작 제작에도 도전해 보면서 이번에 공부한 내용을 활용해 보고 싶습니다.

읽어주셔서 감사합니다. (꾸벅)

## 참고자료

- AFL++ 공식 홈페이지: [https://aflplus.plus/](https://aflplus.plus/)
- AFL++ GitHub: [https://github.com/AFLplusplus/AFLplusplus](https://github.com/AFLplusplus/AFLplusplus)
- AFL++ Fuzzing in Depth: [https://github.com/AFLplusplus/AFLplusplus/blob/stable/docs/fuzzing_in_depth.md](https://github.com/AFLplusplus/AFLplusplus/blob/stable/docs/fuzzing_in_depth.md)
- AFL++ Binary-only Fuzzing: [https://aflplus.plus/docs/fuzzing_binary-only_targets/](https://aflplus.plus/docs/fuzzing_binary-only_targets/)
- Jackalope GitHub: [https://github.com/googleprojectzero/Jackalope](https://github.com/googleprojectzero/Jackalope)
- TinyInst GitHub: [https://github.com/googleprojectzero/TinyInst](https://github.com/googleprojectzero/TinyInst)
- LLVM libFuzzer: [https://llvm.org/docs/LibFuzzer.html](https://llvm.org/docs/LibFuzzer.html)
- Google Fuzzing: [https://github.com/google/fuzzing](https://github.com/google/fuzzing)
- Google Fuzzing Glossary: [https://github.com/google/fuzzing/blob/master/docs/glossary.md](https://github.com/google/fuzzing/blob/master/docs/glossary.md)
- OSS-Fuzz: [https://google.github.io/oss-fuzz/](https://google.github.io/oss-fuzz/)
- AddressSanitizer: [https://clang.llvm.org/docs/AddressSanitizer.html](https://clang.llvm.org/docs/AddressSanitizer.html)
- UndefinedBehaviorSanitizer: [https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html](https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html)
