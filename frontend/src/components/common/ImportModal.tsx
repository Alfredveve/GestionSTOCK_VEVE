import { useState, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload, FileSpreadsheet, Loader2, AlertCircle, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface ImportResult {
  success: boolean;
  created: number;
  updated: number;
  errors: string[];
  error?: string;
}

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File) => Promise<ImportResult>;
  title?: string;
  description?: string;
  templateUrl?: string; // Future use
}

export function ImportModal({ 
  isOpen, 
  onClose, 
  onUpload, 
  title = "Importer des données", 
  description = "Sélectionnez un fichier Excel ou CSV pour importer vos données." 
}: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setResult(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.xlsx') || droppedFile.name.endsWith('.xls') || droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile);
        setResult(null);
      } else {
        toast.error("Format de fichier non supporté. Veuillez utiliser Excel (.xlsx, .xls) ou CSV.");
      }
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    try {
      setIsUploading(true);
      const res = await onUpload(file);
      setResult(res);
      if (res.success) {
        toast.success(`${res.created + res.updated} produits traités`);
      }
    } catch (error: unknown) {
      console.error(error);
      const errorMessage = error instanceof Error ? error.message : "Erreur lors de l'importation";
      setResult({ 
        success: false, 
        created: 0,
        updated: 0,
        errors: [errorMessage]
      });
      toast.error(errorMessage);
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setResult(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden bg-card border-none shadow-2xl rounded-3xl">
        <div className="bg-foreground p-6 text-background">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <div className="p-2 bg-primary rounded-lg">
                <Upload className="h-5 w-5 text-foreground" />
              </div>
              {title}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {description}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6">
          {!result?.success ? (
            <div className="space-y-4">
              <div 
                className={cn(
                  "border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center transition-all cursor-pointer",
                  isDragOver ? "border-primary bg-primary/10" : "border-border hover:border-border hover:bg-muted",
                  file ? "bg-muted border-primary" : ""
                )}
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  accept=".xlsx, .xls, .csv" 
                  onChange={handleFileChange}
                  aria-label="Upload Excel or CSV file"
                  title="Upload Excel or CSV file"
                />
                
                {file ? (
                  <div className="flex flex-col items-center animate-in fade-in zoom-in duration-300">
                    <div className="h-16 w-16 bg-primary/15 text-primary rounded-2xl flex items-center justify-center mb-4">
                      <FileSpreadsheet className="h-8 w-8" />
                    </div>
                    <p className="font-bold text-muted-foreground max-w-[200px] truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground font-medium">{(file.size / 1024).toFixed(1)} KB</p>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={(e) => { e.stopPropagation(); setFile(null); }}
                      className="mt-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      Supprimer
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="h-12 w-12 bg-muted text-muted-foreground rounded-full flex items-center justify-center mb-4">
                      <Upload className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-bold text-muted-foreground">Cliquez pour sélectionner un fichier</p>
                    <p className="text-xs text-muted-foreground mt-1">ou glissez-déposez ici (Excel, CSV)</p>
                  </>
                )}
              </div>

              {result?.success === false && (
                <div className="bg-destructive/10 text-destructive p-4 rounded-xl text-sm space-y-2 border border-destructive">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="h-4 w-4" />
                    <span>Échec de l'importation</span>
                  </div>
                  <p>{result.error}</p>
                  {result.errors && result.errors.length > 0 && (
                    <div className="mt-2 pl-4 border-l-2 border-destructive text-xs space-y-1 max-h-32 overflow-y-auto">
                        {result.errors.map((err: string, i: number) => (
                            <p key={i}>{err}</p>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="py-8 flex flex-col items-center text-center animate-in fade-in zoom-in duration-300">
              <div className="h-20 w-20 bg-success/15 text-success rounded-full flex items-center justify-center mb-4">
                <CheckCircle className="h-10 w-10" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Importation terminée !</h3>
              <div className="text-muted-foreground mb-6 space-y-1">
                <p><span className="font-bold text-success">{result.created}</span> nouveaux produits créés</p>
                <p><span className="font-bold text-primary">{result.updated}</span> produits mis à jour</p>
              </div>
              
              {result.errors && result.errors.length > 0 && (
                <div className="w-full bg-warning/10 text-warning p-4 rounded-xl text-left text-sm mb-4 border border-warning">
                   <p className="font-bold mb-2 flex items-center gap-2">
                     <AlertCircle className="h-4 w-4" /> 
                     Quelques avertissements :
                   </p>
                   <ul className="list-disc list-inside text-xs space-y-1 max-h-32 overflow-y-auto">
                     {result.errors.map((err: string, i: number) => (
                       <li key={i}>{err}</li>
                     ))}
                   </ul>
                </div>
              )}

              <Button onClick={handleClose} className="bg-foreground text-background hover:bg-foreground px-8 rounded-xl font-bold h-12">
                Terminer
              </Button>
            </div>
          )}
        </div>

        {!result?.success && (
          <div className="p-4 bg-muted border-t border-border flex justify-end gap-3">
            <Button variant="ghost" onClick={handleClose} disabled={isUploading} className="font-bold text-muted-foreground">
              Annuler
            </Button>
            <Button 
              onClick={handleUpload} 
              disabled={!file || isUploading}
              className="bg-primary hover:bg-primary text-primary-foreground font-bold px-6 shadow-lg shadow-primary/20"
            >
              {isUploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Importation...
                </>
              ) : (
                "Importer maintenant"
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
