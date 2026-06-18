import React, { useState, useEffect, useRef } from 'react';

// Konstanta API Gemini (Model 2.5 Flash Preview dengan Google Search Grounding)
const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent";

export default function App() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Halo! Saya adalah CariAI. Saya dilengkapi dengan integrasi **Google Search** secara real-time. Ada yang bisa saya bantu cari tahu hari ini?',
      sources: []
    }
  ]);
  const [input, setInput] = useState('');
  const [useSearch, setUseSearch] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [markedReady, setMarkedReady] = useState(false);
  const messagesEndRef = useRef(null);

  // Load library 'marked' untuk merender Markdown dengan aman dan cantik
  useEffect(() => {
    const script = document.createElement('script');
    script.src = "https://cdn.jsdelivr.net/npm/marked/marked.min.js";
    script.async = true;
    script.onload = () => {
      // Konfigurasi marked agar membuka link di tab baru
      if (window.marked) {
        window.marked.use({
          gfm: true,
          breaks: true,
        });
        setMarkedReady(true);
      }
    };
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  // Otomatis scroll ke pesan terbaru
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Fungsi helper untuk merender teks Markdown ke HTML secara aman
  const renderMarkdown = (text) => {
    if (markedReady && window.marked) {
      try {
        return { __html: window.marked.parse(text) };
      } catch (e) {
        return { __html: text.replace(/\n/g, '<br/>') };
      }
    }
    // Fallback jika library marked belum termuat
    return { __html: text.replace(/\n/g, '<br/>') };
  };

  // Implementasi API Call dengan Eksponensial Backoff (Maksimal 5 kali percobaan)
  const callGeminiWithBackoff = async (userPrompt, searchEnabled) => {
    const apiKey = ""; // API Key dikosongkan karena akan diinjeksi oleh environment saat runtime
    const url = `${API_URL}?key=${apiKey}`;

    const payload = {
      contents: [{
        parts: [{ text: userPrompt }]
      }],
      systemInstruction: {
        parts: [{
          text: "Anda adalah asisten AI bahasa Indonesia yang cerdas, sopan, dan sangat akurat. Jika fitur pencarian web aktif, gunakan hasil pencarian Google tersebut untuk memberikan informasi yang paling up-to-date dan faktual."
        }]
      }
    };

    // Integrasi Google Search Grounding jika diaktifkan oleh user
    if (searchEnabled) {
      payload.tools = [{ "google_search": {} }];
    }

    let delay = 1000; // Mulai dari 1 detik
    for (let i = 0; i < 5; i++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return data;
      } catch (error) {
        if (i === 4) {
          throw error; // Lempar error jika semua retry gagal
        }
        // Tunggu sebelum mencoba kembali (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2; // Lipat gandakan waktu tunggu
      }
    }
  };

  // Fungsi untuk mengirim pesan
  const handleSendMessage = async (textToSend) => {
    const query = textToSend || input;
    if (!query.trim() || isLoading) return;

    setErrorMsg('');
    setInput('');
    setIsLoading(true);

    // Tambahkan pesan user ke UI
    const updatedMessages = [...messages, { role: 'user', text: query }];
    setMessages(updatedMessages);

    try {
      const responseData = await callGeminiWithBackoff(query, useSearch);

      // Ekstraksi jawaban teks dari respon Gemini
      const aiText = responseData.candidates?.[0]?.content?.parts?.[0]?.text || "Maaf, saya tidak mendapatkan jawaban yang valid.";

      // Ekstraksi data grounding (sumber dari Google Search jika ada)
      const attributions = responseData.candidates?.[0]?.groundingMetadata?.groundingAttributions || [];
      const formattedSources = attributions.map(attr => ({
        title: attr.web?.title || 'Sumber Informasi',
        uri: attr.web?.uri || '#'
      })).filter(source => source.uri !== '#');

      // Hilangkan duplikasi sumber berdasarkan URI
      const uniqueSources = Array.from(new Map(formattedSources.map(item => [item.uri, item])).values());

      setMessages(prev => [...prev, {
        role: 'assistant',
        text: aiText,
        sources: uniqueSources
      }]);

    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal terhubung ke AI. Silakan coba beberapa saat lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  // Rekomendasi Pertanyaan Cepat
  const quickPrompts = [
    { title: "Berita Teknologi Terbaru", desc: "Apa tren teknologi hangat minggu ini?" },
    { title: "Cuaca & Info Aktual", desc: "Bagaimana kondisi cuaca di Jakarta hari ini?" },
    { title: "Sejarah & Fakta", desc: "Siapa penemu world wide web dan kapan dibuat?" }
  ];

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 font-sans antialiased">
      
      {/* HEADER UTAMA */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-violet-500/20">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" className="w-6 h-6 text-white animate-pulse">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.637 10.637z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-violet-400 to-indigo-300 bg-clip-text text-transparent">CariAI</h1>
            <p className="text-xs text-slate-400">Asisten Pintar Terkoneksi Google Search</p>
          </div>
        </div>

        {/* TOGGLE PENCARIAN GOOGLE */}
        <div className="flex items-center space-x-3 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700/50">
          <span className="text-xs font-semibold text-slate-300 hidden sm:inline">Pencarian Google</span>
          <button 
            onClick={() => setUseSearch(!useSearch)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${useSearch ? 'bg-violet-600' : 'bg-slate-700'}`}
          >
            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${useSearch ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </header>

      {/* CHAT CONTAINER AREA */}
      <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 max-w-4xl w-full mx-auto space-y-6">
        
        {messages.map((msg, index) => (
          <div 
            key={index} 
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-fadeIn`}
          >
            {/* Tag Pengirim */}
            <span className="text-xs text-slate-500 mb-1 px-1">
              {msg.role === 'user' ? 'Anda' : 'CariAI'}
            </span>

            {/* Bubble Chat */}
            <div 
              className={`max-w-[85%] rounded-2xl px-5 py-4 shadow-md ${
                msg.role === 'user' 
                  ? 'bg-gradient-to-br from-violet-600 to-indigo-600 text-white rounded-tr-none' 
                  : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none'
              }`}
            >
              {/* Teks Utama (Render Markdown) */}
              <div 
                className="prose prose-invert max-w-none text-sm leading-relaxed"
                dangerouslySetInnerHTML={renderMarkdown(msg.text)}
              />

              {/* Tampilkan Sumber Grounding (Referensi Google Search) */}
              {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-800/60">
                  <div className="flex items-center space-x-1.5 text-xs font-semibold text-indigo-400 mb-2">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9s2.015-9 4.5-9yM3 9.75a29.196 29.196 0 0118 0M3 14.25a29.196 29.196 0 0118 0" />
                    </svg>
                    <span>Sumber Penelusuran Google:</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {msg.sources.map((src, sIdx) => (
                      <a 
                        key={sIdx} 
                        href={src.uri} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-xs px-2.5 py-1 rounded-lg text-slate-300 transition-all duration-200"
                      >
                        <span className="truncate max-w-[150px]">{src.title}</span>
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" className="w-3 h-3 text-slate-400">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </svg>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* LOADING INDICATOR (SHIMMER EFFECT) */}
        {isLoading && (
          <div className="flex flex-col items-start animate-pulse">
            <span className="text-xs text-slate-500 mb-1 px-1">CariAI sedang mencari informasi...</span>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-none p-5 max-w-[80%] w-full space-y-3">
              <div className="h-4 bg-slate-800 rounded-md w-3/4"></div>
              <div className="h-4 bg-slate-800 rounded-md w-5/6"></div>
              <div className="h-4 bg-slate-800 rounded-md w-1/2"></div>
            </div>
          </div>
        )}

        {/* ERROR BOX */}
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm flex items-center space-x-3">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" className="w-5 h-5 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* PANEL MEMULAI PERCAKAPAN (JIKA CHAT MASIH SEDIKIT) */}
        {messages.length === 1 && !isLoading && (
          <div className="pt-8">
            <h3 className="text-sm font-semibold text-slate-400 mb-3 text-center">Rekomendasi Pertanyaan:</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {quickPrompts.map((prompt, pIdx) => (
                <button
                  key={pIdx}
                  onClick={() => handleSendMessage(prompt.desc)}
                  className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800/80 hover:border-violet-500/50 text-left p-4 rounded-xl transition duration-200"
                >
                  <p className="text-xs font-bold text-violet-400 mb-1">{prompt.title}</p>
                  <p className="text-xs text-slate-400 line-clamp-2">{prompt.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* INPUT FORM */}
      <footer className="border-t border-slate-800 bg-slate-950 px-4 py-4 sticky bottom-0">
        <div className="max-w-4xl mx-auto">
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
            className="relative flex items-center bg-slate-900 border border-slate-800 hover:border-slate-700 focus-within:border-violet-500 focus-within:ring-1 focus-within:ring-violet-500/20 rounded-2xl transition duration-200 p-1.5"
          >
            {/* Indikator Status Pencarian Aktif */}
            <div className="pl-3 pr-2 hidden sm:flex items-center space-x-1.5 text-xs font-semibold text-slate-400">
              <span className={`w-2 h-2 rounded-full ${useSearch ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`} />
              <span>{useSearch ? 'Web Aktif' : 'Internal'}</span>
            </div>

            {/* Input Input */}
            <input 
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={useSearch ? "Tanyakan apa saja secara real-time..." : "Tanyakan sesuatu ke AI..."}
              className="flex-1 bg-transparent border-0 py-3 px-3 text-sm focus:outline-none focus:ring-0 text-slate-100 placeholder-slate-500"
              disabled={isLoading}
            />

            {/* Tombol Kirim */}
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={`p-3 rounded-xl transition duration-200 ${
                input.trim() && !isLoading
                  ? 'bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/10'
                  : 'bg-slate-800 text-slate-600 cursor-not-allowed'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.768 59.768 0 013.27 20.875L5.999 12zm0 0h7.5" />
              </svg>
            </button>
          </form>

          {/* Footer Info Teknis */}
          <p className="text-[10px] text-center text-slate-600 mt-2">
            Didukung oleh Google Gemini 2.5 Flash dengan Google Search Grounding.
          </p>
        </div>
      </footer>

    </div>
  );
}
