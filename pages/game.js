import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';

let socket;

export default function GamePage() {
  const [isConnected, setIsConnected] = useState(false);
  const [player, setPlayer] = useState(null);
  const [flags, setFlags] = useState([]);
  const [playerName, setPlayerName] = useState('');
  const [gameJoined, setGameJoined] = useState(false);
  const [selectedFlag, setSelectedFlag] = useState(null);
  const [flagAnswer, setFlagAnswer] = useState('');
  const [messages, setMessages] = useState([]);
  const [hints, setHints] = useState({});
  const [attacks, setAttacks] = useState([]);
  const [isUnderAttack, setIsUnderAttack] = useState(false);

  useEffect(() => {
    socketInitializer();
    
    return () => {
      if (socket) socket.disconnect();
    };
  }, []);

  const socketInitializer = async () => {
    socket = io();

    socket.on('connect', () => {
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('game-state', (data) => {
      setFlags(data.flags);
      setPlayer(data.player);
    });

    socket.on('flag-result', (data) => {
      addMessage(data.message, data.success ? 'success' : 'error');
      if (data.success) {
        setPlayer(prev => ({ ...prev, score: prev.score + data.points }));
        setFlagAnswer('');
        setSelectedFlag(null);
      }
    });

    socket.on('hint-result', (data) => {
      if (data.success) {
        setHints(prev => ({
          ...prev,
          [selectedFlag]: [...(prev[selectedFlag] || []), data.hint]
        }));
        setPlayer(prev => ({ ...prev, coins: data.coinsLeft }));
        addMessage(`Hint: ${data.hint}`, 'info');
      } else {
        addMessage(data.message, 'error');
      }
    });

    socket.on('attack-result', (data) => {
      addMessage(data.message, data.success ? 'success' : 'error');
      if (data.success) {
        setPlayer(prev => ({ ...prev, coins: data.coinsLeft }));
      }
    });

    socket.on('attack-launched', (attack) => {
      setAttacks(prev => [...prev, attack]);
      setIsUnderAttack(true);
      addMessage(`🚨 ${attack.attacker} launched a ${attack.type} attack!`, 'warning');
      
      // Simulate attack effects
      if (attack.type === 'sleep') {
        // Disable interface for a few seconds
        setTimeout(() => setIsUnderAttack(false), attack.duration);
      }
    });

    socket.on('attack-ended', (attackId) => {
      setAttacks(prev => prev.filter(a => a.id !== attackId));
      setIsUnderAttack(false);
      addMessage('Attack ended!', 'info');
    });

    socket.on('game-message', (data) => {
      addMessage(data.message, data.type || 'info');
    });
  };

  const addMessage = (message, type) => {
    setMessages(prev => [...prev, { 
      id: Date.now(), 
      text: message, 
      type, 
      timestamp: new Date().toLocaleTimeString() 
    }].slice(-10));
  };

  const joinGame = () => {
    if (playerName.trim()) {
      socket.emit('join-game', { name: playerName.trim() });
      setGameJoined(true);
    }
  };

  const submitFlag = () => {
    if (selectedFlag && flagAnswer.trim()) {
      socket.emit('submit-flag', {
        flagId: selectedFlag,
        answer: flagAnswer.trim()
      });
    }
  };

  const buyHint = () => {
    if (selectedFlag) {
      const currentHints = hints[selectedFlag] || [];
      socket.emit('buy-hint', {
        flagId: selectedFlag,
        hintIndex: currentHints.length
      });
    }
  };

  const launchAttack = (attackType) => {
    socket.emit('launch-attack', { attackType });
  };

  if (!gameJoined) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="bg-gray-800 p-8 rounded-lg shadow-xl max-w-md w-full">
          <h1 className="text-3xl font-bold mb-6 text-center text-red-400">
            🏴‍☠️ Hack My Box
          </h1>
          <div className="mb-4">
            <label className="block text-sm font-medium mb-2">Player Name:</label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full p-3 border border-gray-600 rounded bg-gray-700 text-white"
              placeholder="Enter your hacker name..."
              onKeyPress={(e) => e.key === 'Enter' && joinGame()}
            />
          </div>
          <button
            onClick={joinGame}
            disabled={!playerName.trim() || !isConnected}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white p-3 rounded font-medium"
          >
            {isConnected ? 'Join Game' : 'Connecting...'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 p-4 shadow-lg">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold text-red-400">🏴‍☠️ Hack My Box</h1>
          {player && (
            <div className="flex items-center space-x-6">
              <span className="text-lg">👤 {player.name}</span>
              <span className="text-lg">🏆 {player.score} pts</span>
              <span className="text-lg">🪙 {player.coins} coins</span>
              <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Flags Section */}
        <div className="lg:col-span-2">
          <div className="bg-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-bold mb-4 text-red-400">🎯 Challenges</h2>
            <div className="space-y-4">
              {flags.map((flag) => (
                <div
                  key={flag.id}
                  className={`p-4 rounded border-2 cursor-pointer transition-all ${
                    selectedFlag === flag.id
                      ? 'border-red-400 bg-gray-700'
                      : 'border-gray-600 hover:border-gray-500 bg-gray-750'
                  } ${player?.solvedFlags.includes(flag.id) ? 'opacity-50' : ''}`}
                  onClick={() => !player?.solvedFlags.includes(flag.id) && setSelectedFlag(flag.id)}
                >
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-medium">
                      {flag.id.toUpperCase()} 
                      {player?.solvedFlags.includes(flag.id) && <span className="text-green-400 ml-2">✓ Solved</span>}
                    </h3>
                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-1 rounded text-xs ${
                        flag.difficulty === 'easy' ? 'bg-green-600' :
                        flag.difficulty === 'medium' ? 'bg-yellow-600' : 'bg-red-600'
                      }`}>
                        {flag.difficulty}
                      </span>
                      <span className="text-yellow-400">{flag.points} pts</span>
                    </div>
                  </div>
                  <p className="text-gray-300">{flag.clue}</p>
                  
                  {selectedFlag === flag.id && !player?.solvedFlags.includes(flag.id) && (
                    <div className="mt-4 space-y-3">
                      {/* Hints */}
                      {hints[flag.id] && hints[flag.id].length > 0 && (
                        <div className="bg-blue-900/30 p-3 rounded">
                          <h4 className="font-medium text-blue-400 mb-2">💡 Hints:</h4>
                          {hints[flag.id].map((hint, index) => (
                            <p key={index} className="text-sm text-blue-300 mb-1">• {hint}</p>
                          ))}
                        </div>
                      )}
                      
                      {/* Flag Input */}
                      <div className="flex space-x-2">
                        <input
                          type="text"
                          value={flagAnswer}
                          onChange={(e) => setFlagAnswer(e.target.value)}
                          placeholder="Enter flag..."
                          className="flex-1 p-2 border border-gray-600 rounded bg-gray-700 text-white"
                          onKeyPress={(e) => e.key === 'Enter' && submitFlag()}
                          disabled={isUnderAttack}
                        />
                        <button
                          onClick={submitFlag}
                          disabled={!flagAnswer.trim() || isUnderAttack}
                          className="bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
                        >
                          Submit
                        </button>
                      </div>
                      
                      {/* Buy Hint Button */}
                      <button
                        onClick={buyHint}
                        disabled={player.coins < 10}
                        className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-3 py-1 rounded text-sm"
                      >
                        Buy Hint (10 coins)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Side Panel */}
        <div className="space-y-6">
          {/* Attack Panel */}
          <div className="bg-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-bold mb-4 text-red-400">⚔️ Attacks</h2>
            <div className="space-y-3">
              <button
                onClick={() => launchAttack('sleep')}
                disabled={player?.coins < 10 || isUnderAttack}
                className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white p-2 rounded text-sm"
              >
                Sleep Attack (10 coins)
                <div className="text-xs opacity-75">Freeze opponents for 10s</div>
              </button>
              
              <button
                onClick={() => launchAttack('jam')}
                disabled={player?.coins < 50 || isUnderAttack}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-gray-600 text-white p-2 rounded text-sm"
              >
                Jam Attack (50 coins)
                <div className="text-xs opacity-75">Disrupt all PCs for 5s</div>
              </button>
              
              <button
                onClick={() => launchAttack('steal')}
                disabled={player?.coins < 100 || isUnderAttack}
                className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white p-2 rounded text-sm"
              >
                Data Steal (100 coins)
                <div className="text-xs opacity-75">Steal team data</div>
              </button>
            </div>

            {/* Active Attacks */}
            {attacks.length > 0 && (
              <div className="mt-4 p-3 bg-red-900/30 rounded">
                <h4 className="font-medium text-red-400 mb-2">🚨 Active Attacks:</h4>
                {attacks.map((attack) => (
                  <div key={attack.id} className="text-sm text-red-300">
                    {attack.attacker}: {attack.type}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Messages */}
          <div className="bg-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-bold mb-4 text-green-400">📢 Messages</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`text-sm p-2 rounded ${
                    msg.type === 'success' ? 'bg-green-900/30 text-green-300' :
                    msg.type === 'error' ? 'bg-red-900/30 text-red-300' :
                    msg.type === 'warning' ? 'bg-yellow-900/30 text-yellow-300' :
                    'bg-blue-900/30 text-blue-300'
                  }`}
                >
                  <span className="text-xs opacity-75">{msg.timestamp}</span>
                  <div>{msg.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Attack Overlay */}
      {isUnderAttack && (
        <div className="fixed inset-0 bg-red-900/50 flex items-center justify-center z-50">
          <div className="bg-red-800 p-8 rounded-lg text-center animate-pulse">
            <h2 className="text-2xl font-bold text-white mb-2">🚨 UNDER ATTACK! 🚨</h2>
            <p className="text-red-200">System temporarily compromised...</p>
          </div>
        </div>
      )}
    </div>
  );
}