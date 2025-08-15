// ============================================================================
// EXAMPLE: HOW TO USE THE IMPROVED INSTRUMENTATION
// ============================================================================

import express from 'express';
import { 
  GameInstrumentation, 
  APIInstrumentation, 
  DataInstrumentation,
  RequestInstrumentation,
  semanticLogger 
} from './improved-instrumentation.js';

const app = express();
app.use(express.json());

// ============================================================================
// EXAMPLE 1: REQUEST-LEVEL INSTRUMENTATION
// ============================================================================

app.use((req, res, next) => {
  // Start request span with semantic context
  const requestSpan = RequestInstrumentation.trackHTTPRequest(req);
  
  // Store span for cleanup
  res.locals.requestSpan = requestSpan;
  
  res.on('finish', () => {
    requestSpan.setAttributes({
      'http.status_code': res.statusCode,
      'http.response_size': res.get('content-length') || 0
    });
    requestSpan.end();
  });
  
  next();
});

// ============================================================================
// EXAMPLE 2: GAME LOGIC WITH SEMANTIC INSTRUMENTATION
// ============================================================================

app.get('/rolldice', async (req, res) => {
  // Track the entire game session
  const sessionSpan = GameInstrumentation.trackGameSession(
    `session_${Date.now()}`,
    req.headers['x-user-id'] as string
  );
  
  try {
    // Business logic with semantic tracking
    const rollValue = Math.floor(Math.random() * 6) + 1;
    
    // Track the specific dice roll
    const rollSpan = GameInstrumentation.trackDiceRoll(rollValue, {
      'game.roll.type': 'standard',
      'game.roll.request_id': req.headers['x-request-id']
    });
    
    // Log business event (not technical detail)
    semanticLogger.gameEvent('Player rolled dice', {
      rollValue,
      isLucky: rollValue === 6,
      gameType: 'standard'
    });
    
    // Fetch random fact with API instrumentation
    const factSpan = APIInstrumentation.trackExternalAPI('uselessfacts', '/api/v2/facts/random');
    const startTime = Date.now();
    
    try {
      const response = await fetch('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en');
      const fact = await response.json();
      
      APIInstrumentation.trackAPISuccess(factSpan, Date.now() - startTime, JSON.stringify(fact).length);
      
      semanticLogger.apiCall('Fetched random fact', {
        provider: 'uselessfacts',
        responseTime: Date.now() - startTime,
        success: true
      });
      
      rollSpan.end();
      factSpan.end();
      
      // Save game result with data instrumentation
      const saveSpan = DataInstrumentation.trackFileOperation('write', 'game-results.json', 'game_result');
      
      const gameResult = {
        roll: rollValue,
        fact: fact.text,
        timestamp: new Date().toISOString(),
        sessionId: sessionSpan.spanContext().spanId
      };
      
      // Simulate file save
      await new Promise(resolve => setTimeout(resolve, 10));
      
      semanticLogger.gameEvent('Game result saved', {
        rollValue,
        hasFactt: true,
        saveLocation: 'local_file'
      });
      
      saveSpan.end();
      sessionSpan.end();
      
      res.json({
        roll: rollValue,
        fact: fact.text,
        lucky: rollValue === 6,
        sessionId: sessionSpan.spanContext().spanId
      });
      
    } catch (error) {
      APIInstrumentation.trackAPIError(factSpan, error as Error);
      semanticLogger.error('Failed to fetch random fact', error as Error, {
        provider: 'uselessfacts',
        rollValue
      });
      
      factSpan.end();
      rollSpan.end();
      sessionSpan.end();
      
      res.json({
        roll: rollValue,
        fact: 'No fact available',
        lucky: rollValue === 6
      });
    }
    
  } catch (error) {
    semanticLogger.error('Game session failed', error as Error);
    sessionSpan.recordException(error as Error);
    sessionSpan.end();
    res.status(500).json({ error: 'Game failed' });
  }
});

// ============================================================================
// EXAMPLE 3: MULTI-ROLL WITH VALIDATION
// ============================================================================

app.get('/multi-roll/:count', (req, res) => {
  const count = parseInt(req.params.count) || 5;
  
  // Validate input
  const validationSpan = DataInstrumentation.trackDataValidation('roll_count', count > 0 && count <= 100);
  
  if (count <= 0 || count > 100) {
    validationSpan.setAttributes({
      'data.validation_errors': JSON.stringify(['Count must be between 1 and 100'])
    });
    validationSpan.end();
    
    semanticLogger.error('Invalid roll count requested', undefined, {
      requestedCount: count,
      validRange: '1-100'
    });
    
    return res.status(400).json({ error: 'Invalid count' });
  }
  
  validationSpan.end();
  
  // Generate rolls
  const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * 6) + 1);
  const average = rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length;
  
  // Track multi-roll operation
  const multiRollSpan = GameInstrumentation.trackMultiRoll(count, rolls, average);
  
  semanticLogger.gameEvent('Multi-roll completed', {
    rollCount: count,
    average,
    maxRoll: Math.max(...rolls),
    minRoll: Math.min(...rolls),
    luckyRolls: rolls.filter(r => r === 6).length
  });
  
  multiRollSpan.end();
  
  res.json({ rolls, average, count });
});

// ============================================================================
// EXAMPLE 4: SIMPLE LOGGING COMPARISON
// ============================================================================

app.get('/simple-roll', (req, res) => {
  const roll = Math.floor(Math.random() * 6) + 1;
  
  // This will be detected as business-relevant and enhanced automatically
  console.log(`Generated ${roll} possible values`);
  console.log('Game result saved to file');
  
  // This will remain as debug log
  console.log('Debug: Internal calculation step');
  
  res.json({ roll });
});

app.listen(3000, () => {
  semanticLogger.businessEvent('Dice game server started', {
    port: 3000,
    environment: process.env.NODE_ENV || 'development',
    version: '2.0.0'
  });
});

// ============================================================================
// KEY IMPROVEMENTS DEMONSTRATED:
//
// 1. SEMANTIC SPANS
//    - "game.session.start" vs "function wrapExportsWithTracing()"
//    - Business meaning over technical implementation
//
// 2. CONTEXT PROPAGATION
//    - Session/user context flows through all operations
//    - No need to manually pass context around
//
// 3. INTELLIGENT LOGGING
//    - Business events go to structured logs
//    - Debug logs stay as console output
//    - Automatic trace correlation
//
// 4. FOCUSED INSTRUMENTATION
//    - Only track what matters for debugging
//    - Rich attributes for meaningful operations
//    - No noise from every function call
//
// 5. ERROR CORRELATION
//    - Errors linked to business context
//    - Failed operations properly tracked
//    - Exception details captured semantically
//
// RESULT: 
// - Easier debugging of real issues
// - Less noise, more signal
// - Business context always available
// - Performance impact minimized
// ============================================================================