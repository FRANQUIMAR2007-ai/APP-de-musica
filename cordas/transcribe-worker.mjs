import { transcribe } from './transcription.mjs';

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ notes: transcribe(data.samples, data.sampleRate) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
