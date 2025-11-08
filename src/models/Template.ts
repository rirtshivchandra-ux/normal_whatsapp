import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

export enum TemplateType {
  TEXT = 'text',
  MEDIA = 'media',
  INTERACTIVE = 'interactive'
}

export interface InteractiveTemplateData {
  type: 'list' | 'buttons';
  header?: {
    type: 'text' | 'image' | 'video' | 'document';
    text?: string;
    mediaUrl?: string;
  };
  body: {
    text: string;
  };
  footer?: {
    text: string;
  };
  action: {
    buttons?: Array<{
      type: 'reply';
      reply: {
        id: string;
        title: string;
      };
    }>;
    sections?: Array<{
      title: string;
      rows: Array<{
        id: string;
        title: string;
        description?: string;
      }>;
    }>;
    button?: string;
  };
}

@Entity({ name: "templates" })
export class Template extends BaseModel {


  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "varchar" })
  name!: string;

  @Column({ 
    type: "enum", 
    enum: TemplateType 
  })
  type!: TemplateType;

  @Column({ type: "text" })
  body!: string;

  @Column({ type: "json" })
  variables!: string[];

  @Column({ type: "varchar", nullable: true })
  mediaUrl?: string;

  @Column({ type: "varchar", nullable: true })
  mediaType?: string;

  @Column({ type: "json", nullable: true })
  interactiveData?: InteractiveTemplateData;

  @Column({ type: "text", nullable: true })
  description?: string;

  @Column({ type: "varchar", nullable: true })
  category?: string;



  @Column({ type: "int", default: 0 })
  usageCount!: number;

  @Column({ type: "timestamp", nullable: true })
  lastUsedAt?: Date;

  // Validation method to extract variables from template body
  extractVariables(): string[] {
    const variableRegex = /\{\{(\w+)\}\}/g;
    const variables: string[] = [];
    let match;
    
    while ((match = variableRegex.exec(this.body)) !== null) {
      if (!variables.includes(match[1])) {
        variables.push(match[1]);
      }
    }
    
    // Also check interactive data for variables
    if (this.interactiveData) {
      const interactiveText = JSON.stringify(this.interactiveData);
      let interactiveMatch;
      while ((interactiveMatch = variableRegex.exec(interactiveText)) !== null) {
        if (!variables.includes(interactiveMatch[1])) {
          variables.push(interactiveMatch[1]);
        }
      }
    }
    
    return variables;
  }

  // Validation method to check if template syntax is valid
  validateSyntax(): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    // Check for unmatched braces
    const openBraces = (this.body.match(/\{\{/g) || []).length;
    const closeBraces = (this.body.match(/\}\}/g) || []).length;
    
    if (openBraces !== closeBraces) {
      errors.push('Unmatched template braces');
    }
    
    // Check for empty variable names
    const emptyVariables = this.body.match(/\{\{\s*\}\}/g);
    if (emptyVariables) {
      errors.push('Empty variable names found');
    }
    
    // Check for invalid variable names (should only contain letters, numbers, underscore)
    const invalidVariables = this.body.match(/\{\{[^a-zA-Z0-9_\s]+\}\}/g);
    if (invalidVariables) {
      errors.push('Invalid variable names (use only letters, numbers, and underscores)');
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
}