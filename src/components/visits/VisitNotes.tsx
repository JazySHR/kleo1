import { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Mic, Square, Play, Pause, Trash2, Save, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

interface VisitNotesProps {
  visitId: string;
  initialNotes: string | null | undefined;
  onNotesUpdated: (notes: string) => void;
}

interface AudioRecording {
  id: string;
  blob: Blob;
  url: string;
  duration: number;
  timestamp: Date;
}

export function VisitNotes({ visitId, initialNotes, onNotesUpdated }: VisitNotesProps) {
  const { toast } = useToast();
  const [notes, setNotes] = useState(initialNotes || '');
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  
  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordings, setRecordings] = useState<AudioRecording[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setNotes(initialNotes || '');
    setHasChanges(false);
  }, [initialNotes]);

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

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      setRecordingDuration(0);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        
        const newRecording: AudioRecording = {
          id: crypto.randomUUID(),
          blob: audioBlob,
          url: audioUrl,
          duration: recordingDuration,
          timestamp: new Date(),
        };
        
        setRecordings(prev => [...prev, newRecording]);
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(100);
      setIsRecording(true);

      // Start duration timer
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('Error starting recording:', error);
      toast({ 
        title: 'Microphone access denied', 
        description: 'Please allow microphone access to record audio notes',
        variant: 'destructive' 
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const playRecording = (recording: AudioRecording) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }

    if (playingId === recording.id) {
      setPlayingId(null);
      return;
    }

    const audio = new Audio(recording.url);
    audioRef.current = audio;
    
    audio.onended = () => {
      setPlayingId(null);
    };
    
    audio.play();
    setPlayingId(recording.id);
  };

  const deleteRecording = (id: string) => {
    const recording = recordings.find(r => r.id === id);
    if (recording) {
      URL.revokeObjectURL(recording.url);
    }
    setRecordings(prev => prev.filter(r => r.id !== id));
    
    if (playingId === id && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
    }
  };

  const appendTranscriptionToNotes = (recordingId: string) => {
    const recording = recordings.find(r => r.id === recordingId);
    if (recording) {
      const timestamp = format(recording.timestamp, 'MMM d, h:mm a');
      const durationStr = formatDuration(recording.duration);
      const noteEntry = `\n\n[Audio Note - ${timestamp} (${durationStr})]`;
      handleNotesChange(notes + noteEntry);
      toast({ title: 'Audio note reference added' });
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Visit Notes
            </CardTitle>
            <CardDescription>Add notes and audio recordings for this visit</CardDescription>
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
          rows={6}
          className="resize-none"
        />

        {/* Audio Recording Section */}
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
              >
                <Mic className="h-4 w-4 mr-2" />
                Record Audio Note
              </Button>
            )}
            {isRecording && (
              <span className="flex items-center gap-2 text-sm text-destructive">
                <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
                Recording...
              </span>
            )}
          </div>

          {/* Recordings List */}
          {recordings.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Audio Recordings</p>
              {recordings.map((recording) => (
                <div 
                  key={recording.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-muted/30"
                >
                  <div className="flex items-center gap-3">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => playRecording(recording)}
                    >
                      {playingId === recording.id ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                    <div>
                      <p className="text-sm font-medium">
                        {format(recording.timestamp, 'h:mm a')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDuration(recording.duration)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => appendTranscriptionToNotes(recording.id)}
                    >
                      Add to Notes
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => deleteRecording(recording.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
