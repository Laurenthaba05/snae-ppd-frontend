/** Les noms des champs tels qu'on les lit à l'écran. */
const labels: Record<string, string> = {
    code: 'Code', nom: 'Intitulé', name: 'Nom', prenom: 'Prénom', sigle: 'Sigle',
    typeInstitution: 'Type d’institution', typeUnite: 'Type d’unité', description: 'Description',
    institutionId: 'Institution', departmentId: 'Département', departementId: 'Département',
    parentId: 'Parent', email: 'Adresse professionnelle', ssoId: 'Identifiant de connexion',
    typeCompte: 'Type de compte', scope: 'Portée', reason: 'Motif', motif: 'Motif',
    title: 'Titre', titre: 'Titre', reference: 'Référence', status: 'Statut', statut: 'Statut',
    documentId: 'Document', dossierId: 'Dossier', fichierId: 'Fichier', fileId: 'Fichier',
    confidentiality: 'Confidentialité', typeDocumentId: 'Type de document',
    dateDebut: 'Date de début', dateFin: 'Date de fin', from: 'Début', to: 'Fin',
    sourceAssignmentId: 'Attribution détenue', delegataireId: 'Destinataire',
    roleId: 'Rôle', utilisateurId: 'Utilisateur', permissionIds: 'Permissions',
    comment: 'Commentaire', required: 'Obligatoire', active: 'Actif',
    classificationNodeId: 'Rubrique du plan de classement', origin: 'Origine', documentDate: 'Date du document', subject: 'Objet',
    successorId: 'Service successeur', actReference: 'Référence de l’acte',
    groupId: 'Groupe', defaultGroup: 'Groupe par défaut', mode: 'Mode', authority: 'Autorité', documentIds: 'Documents',
    dossierIds: 'Dossiers', classificationNodeIds: 'Rubriques du plan de classement', decisionMotif: 'Motif de la décision',
};

export function fieldLabel(key: string): string {
    const text = labels[key] ?? key.replace(/([a-zà-ÿ])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
}
