import { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Mic, Square, Save, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface VisitNotesProps {
  visitId: string;
  initialNotes: string | null | undefined;
  onNotesUpdated: (notes: string) => void;
}

// Check for browser speech recognition support
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export function VisitNotes({ visitId, initialNotes, onNotesUpdated }: VisitNotesProps) {
  const { toast } = useToast();
  const [notes, setNotes] = useState(initialNotes || '');
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  
  // Speech recognition state
  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setNotes(initialNotes || '');
    setHasChanges(false);
  }, [initialNotes]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const handleNotesChange = (value: string) => {
    setNotes(value);
    setHasChanges(value !== (initialNotes || ''));
  };

  const saveNotes = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from('visits')
        .update({ notes })
        .eq('id', visitId);

      if (error) throw error;

      toast({ title: 'Notes saved successfully' });
      setHasChanges(false);
      onNotesUpdated(notes);
    } catch (error) {
      console.error('Error saving notes:', error);
      toast({ title: 'Failed to save notes', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const startRecording = () => {
    if (!SpeechRecognition) {
      toast({ 
        title: 'Speech recognition not supported', 
        description: 'Please use Chrome, Edge, or Safari for voice notes',
        variant: 'destructive' 
      });
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      let finalTranscriptBuffer = '';

      recognition.onstart = () => {
        setIsRecording(true);
        setRecordingDuration(0);
        setInterimTranscript('');
        finalTranscriptBuffer = '';
        
        // Start duration timer
        timerRef.current = setInterval(() => {
          setRecordingDuration(prev => prev + 1);
        }, 1000);
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcript;
          } else {
            interim += transcript;
          }
        }

        if (final) {
          finalTranscriptBuffer += final;
        }
        setInterimTranscript(finalTranscriptBuffer + interim);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        if (event.error !== 'no-speech') {
          toast({ 
            title: 'Recording error', 
            description: event.error === 'not-allowed' 
              ? 'Microphone access denied. Please allow microphone access.'
              : `Error: ${event.error}`,
            variant: 'destructive' 
          });
        }
        stopRecording();
      };

      recognition.onend = () => {
        // Recognition ended, finalize if we have content
        if (finalTranscriptBuffer.trim() || interimTranscript.trim()) {
          const transcribedText = (finalTranscriptBuffer || interimTranscript).trim();
          if (transcribedText) {
            const separator = notes.trim() ? '\n\n' : '';
            const newNotes = notes + separator + transcribedText;
            handleNotesChange(newNotes);
            toast({ title: 'Voice note added to notes' });
          }
        }
        
        setIsRecording(false);
        setInterimTranscript('');
        
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error('Error starting recording:', error);
      toast({ 
        title: 'Failed to start recording', 
        variant: 'destructive' 
      });
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const speechSupported = !!SpeechRecognition;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Visit Notes
            </CardTitle>
            <CardDescription>Add notes using text or voice dictation</CardDescription>
          </div>
          <Button 
            size="sm" 
            onClick={saveNotes} 
            disabled={saving || !hasChanges}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Notes
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Text Notes */}
        <Textarea
          placeholder="Add notes about this visit..."
          value={notes}
          onChange={(e) => handleNotesChange(e.target.value)}
          rows={8}
          className="resize-none"
        />

        {/* Voice Recording Section */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {isRecording ? (
              <Button 
                variant="destructive" 
                size="sm"
                onClick={stopRecording}
              >
                <Square className="h-4 w-4 mr-2" />
                Stop ({formatDuration(recordingDuration)})
              </Button>
            ) : (
              <Button 
                variant="outline" 
                size="sm"
                onClick={startRecording}
                disabled={!speechSupported}
              >
                <Mic className="h-4 w-4 mr-2" />
                {speechSupported ? 'Dictate Notes' : 'Speech not supported'}
              </Button>
            )}
            {isRecording && (
              <span className="flex items-center gap-2 text-sm text-destructive">
                <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
                Listening... speak now
              </span>
            )}
          </div>

          {/* Live Transcription Preview */}
          {isRecording && interimTranscript && (
            <div className="p-3 rounded-lg border bg-muted/30">
              <p className="text-xs text-muted-foreground mb-1">Live transcription:</p>
              <p className="text-sm italic">{interimTranscript}</p>
            </div>
          )}

          {!speechSupported && (
            <p className="text-xs text-muted-foreground">
              Voice dictation requires Chrome, Edge, or Safari browser.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
