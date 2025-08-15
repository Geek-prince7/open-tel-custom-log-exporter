# Ultimate Decorator & SDK Development Guide

## Table of Contents
1. [TypeScript/JavaScript Decorators](#typescript-decorators)
2. [Python Decorators](#python-decorators)
3. [SDK Architecture Patterns](#sdk-architecture)
4. [Instrumentation Best Practices](#instrumentation)
5. [Error Handling & Performance](#error-performance)
6. [Practical Examples](#examples)

## TypeScript/JavaScript Decorators {#typescript-decorators}

### What are Decorators?
Decorators are a design pattern that allows behavior to be added to objects dynamically without altering their structure. In TypeScript, decorators use the `@decorator` syntax.

### Types of Decorators

#### 1. Method Decorators
```typescript
function trace(target: any, propertyName: string, descriptor: PropertyDescriptor) {
  const method = descriptor.value;
  
  descriptor.value = function(...args: any[]) {
    console.log(`Calling ${propertyName} with args:`, args);
    const result = method.apply(this, args);
    console.log(`${propertyName} returned:`, result);
    return result;
  };
}

class Calculator {
  @trace
  add(a: number, b: number): number {
    return a + b;
  }
}
```

#### 2. Class Decorators
```typescript
function logClass<T extends { new(...args: any[]): {} }>(constructor: T) {
  return class extends constructor {
    constructor(...args: any[]) {
      console.log(`Creating instance of ${constructor.name}`);
      super(...args);
    }
  };
}

@logClass
class Service {
  constructor(public name: string) {}
}
```

#### 3. Property Decorators
```typescript
function readonly(target: any, propertyName: string) {
  Object.defineProperty(target, propertyName, {
    writable: false,
    enumerable: true,
    configurable: false
  });
}

class Config {
  @readonly
  apiUrl: string = "https://api.example.com";
}
```

#### 4. Parameter Decorators
```typescript
function validate(target: any, propertyName: string, parameterIndex: number) {
  // Store validation metadata
  const existingValidators = Reflect.getMetadata("validators", target, propertyName) || [];
  existingValidators[parameterIndex] = true;
  Reflect.defineMetadata("validators", existingValidators, target, propertyName);
}

class UserService {
  createUser(@validate email: string, @validate password: string) {
    // Method implementation
  }
}
```

### Advanced Decorator Patterns

#### Decorator Factory Pattern
```typescript
function retry(maxAttempts: number = 3, delay: number = 1000) {
  return function(target: any, propertyName: string, descriptor: PropertyDescriptor) {
    const method = descriptor.value;
    
    descriptor.value = async function(...args: any[]) {
      let attempts = 0;
      
      while (attempts < maxAttempts) {
        try {
          return await method.apply(this, args);
        } catch (error) {
          attempts++;
          if (attempts >= maxAttempts) throw error;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    };
  };
}

class ApiService {
  @retry(3, 2000)
  async fetchData(): Promise<any> {
    // API call that might fail
  }
}
```

#### Composition of Decorators
```typescript
function time(target: any, propertyName: string, descriptor: PropertyDescriptor) {
  const method = descriptor.value;
  
  descriptor.value = function(...args: any[]) {
    const start = Date.now();
    const result = method.apply(this, args);
    console.log(`${propertyName} took ${Date.now() - start}ms`);
    return result;
  };
}

function cache(target: any, propertyName: string, descriptor: PropertyDescriptor) {
  const method = descriptor.value;
  const cacheMap = new Map();
  
  descriptor.value = function(...args: any[]) {
    const key = JSON.stringify(args);
    if (cacheMap.has(key)) {
      return cacheMap.get(key);
    }
    const result = method.apply(this, args);
    cacheMap.set(key, result);
    return result;
  };
}

class DataService {
  @time
  @cache
  @retry(3)
  async processData(input: any): Promise<any> {
    // Heavy computation
  }
}
```

### Metadata with Decorators
```typescript
import "reflect-metadata";

const METADATA_KEY = Symbol("instrumentation");

function instrument(spanName?: string) {
  return function(target: any, propertyName: string, descriptor: PropertyDescriptor) {
    const existingMetadata = Reflect.getMetadata(METADATA_KEY, target) || {};
    existingMetadata[propertyName] = {
      spanName: spanName || propertyName,
      instrumented: true
    };
    Reflect.defineMetadata(METADATA_KEY, existingMetadata, target);
    
    // Apply instrumentation logic
    const method = descriptor.value;
    descriptor.value = function(...args: any[]) {
      // Start span, call method, end span
    };
  };
}
```

### Modern ES2022+ Decorators
```typescript
// New decorator syntax (Stage 3)
function logged(target: Function, context: ClassMethodDecoratorContext) {
  return function(this: any, ...args: any[]) {
    console.log(`Calling ${String(context.name)}`);
    return target.call(this, ...args);
  };
}

class Service {
  @logged
  process() {
    // Method implementation
  }
}
```

## Key Concepts for SDK Development

### 1. Non-intrusive Instrumentation
Your decorators should not modify the original behavior unless explicitly intended.

### 2. Error Handling
Always wrap decorator logic in try-catch to prevent breaking the original method.

### 3. Performance Considerations
Minimize overhead in decorator logic, especially for hot code paths.

### 4. Type Safety
Maintain TypeScript type information through decorators.

### 5. Configurability
Allow users to configure decorator behavior through options.

---

*This is Part 1 of the comprehensive guide. Continue reading the next sections for Python decorators, SDK architecture patterns, and advanced instrumentation techniques.*