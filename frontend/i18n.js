// Interface translations. French is the default for ISTMT; Arabic switches the page to right-to-left.
import { qualityAr, qualityEn, qualityFr } from './i18n-quality.js';
import { homeAr, homeEn, homeFr } from './i18n-home.js';
export const languages = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']];
const codes = languages.map(([code]) => code);

const en = {
  overview: 'Overview', analytics: 'Analytics', rooms: 'Rooms', manageAccess: 'Manage access', myAccount: 'My account', signOut: 'Sign out', language: 'Language',
  adminLabel: 'Administration', adminTitle: 'Maintenance overview', adminDescription: 'Review incoming reports, assign technicians, and follow repairs.',
  reportQueue: 'Report queue', allReports: 'All reports', recentActivity: 'Recent activity', adminEmpty: 'Your queue is clear', adminEmptyDetail: 'New reports from students and professors will appear here.',
  professorLabel: 'Faculty workspace', professorTitle: 'Teaching-room support', professorDescription: 'Report a classroom issue and follow repairs affecting your teaching rooms.',
  reportRoomIssue: 'Report a room issue', teachingReports: 'Teaching-room reports', allMyReports: 'All my reports', myTeachingRooms: 'My teaching rooms',
  professorEmpty: 'No teaching-room reports yet', professorEmptyDetail: 'Submit an issue with a salle number to start tracking its repair.',
  studentLabel: 'Student workspace', studentTitle: 'My maintenance desk', studentDescription: 'Report a problem with a room or its equipment and track the repair here.',
  reportIssue: 'Report an issue', myReports: 'My reports', recentUpdates: 'Recent updates', studentEmpty: 'Your first report starts here', studentEmptyDetail: 'Add a salle number and a short description to report a problem.',
  technicianLabel: 'Technician workspace', technicianTitle: 'Repair workbench', technicianDescription: 'Find your next assignment, update work in progress, and record completed repairs.',
  viewAssignments: 'View assignments', myAssignments: 'My assignments', allAssignments: 'All assignments', workInProgress: 'Work in progress',
  technicianEmpty: 'No assigned repairs', technicianEmptyDetail: 'Jobs will appear here when an administrator assigns them to you.',
  awaitingReview: 'Awaiting review', activeRepairs: 'Active repairs', overdueCount: 'Overdue', resolvedCount: 'Resolved', roomsReported: 'Rooms reported', openIssues: 'Open issues',
  reportsSubmitted: 'Reports submitted', openReports: 'Open reports', readyToStart: 'Ready to start', inProgressCount: 'In progress', workspaceStats: 'Workspace statistics',
  noMatches: 'No matching reports', noMatchesDetail: 'Try another search or filter.', clearFilters: 'Clear filters', resultCount: '{n} of {total} reports',
  searchPlaceholder: 'Search reports', searchLabel: 'Search by title, salle, building, category or reference', status: 'Status', allStatuses: 'All statuses',
  sortBy: 'Sort by', sortNewest: 'Newest first', sortOldest: 'Oldest first', sortPriority: 'Highest priority', sortDue: 'Due soonest',
  moreFilters: 'More filters', category: 'Category', allCategories: 'All categories', priority: 'Priority', allPriorities: 'All priorities', building: 'Building', allBuildings: 'All buildings',
  technician: 'Technician', allTechnicians: 'All technicians', from: 'From', to: 'To', overdueOnly: 'Overdue only',
  priorityLabel: '{p} priority', dueIn: 'Due {when}', overdue: 'Overdue', overdueSince: 'Target passed {when}', alsoAffectedCount: '{n} more affected', alsoAffected: 'Also affected', peopleCount: '{n} people',
  openOfTotal: '{open} open · {total} total', noRooms: 'No rooms to show', noRoomsDetail: 'Rooms appear here when you submit a teaching-room report.',
  noInProgress: 'No repairs in progress', noInProgressDetail: 'Start an assigned repair to see it here.', noActivity: 'No activity yet', noActivityDetail: 'Report updates and repair notes will appear here.',
  evSubmitted: 'Report submitted.', evAssigned: 'Assigned to {name} with {p} priority.', evReassigned: 'Reassigned from {from} to {name} with {p} priority.', evUnassigned: 'Returned to the review queue.',
  evPriority: 'Priority changed to {p}.', evRejected: 'Report rejected.', evStarted: 'Repair started.', evResolved: 'Repair completed.', evFollowed: 'Also affected by this problem.',
  administration: 'Administration', manageAccessIntro: 'Invite members, set technician specialties, reset passwords and deactivate accounts.', memberAccess: 'Member access',
  email: 'Email address', role: 'Role', chooseRole: 'Choose a role', allRoles: 'All roles', specialties: 'Specialties', specialtiesHint: 'Used to suggest the right technician for each report category.',
  saveAccess: 'Save access', activationLink: 'One-time activation link', activationHelp: 'Send this link privately to the invited member. It expires in 24 hours.',
  resetLinkLabel: 'One-time password reset link', resetLinkHelp: 'Send this link privately to the member. It expires in 1 hour.', linkEmailed: 'Emailed to {email}. You can also copy the link below.',
  copyLink: 'Copy link', linkCopied: 'Link copied.', linkSelected: 'The link is selected. Use your device’s Copy command.', members: 'Members', searchMembers: 'Search members',
  awaitingActivation: 'Awaiting activation', deactivated: 'Deactivated', edit: 'Edit', resetLink: 'Reset link', deactivate: 'Deactivate', reactivate: 'Reactivate',
  noMembers: 'No members listed', noMembersDetail: 'Saved member roles will appear here.', invitationEmailed: 'Invitation emailed to {email}.', invitationReady: 'Invitation ready for {email}.',
  accessUpdated: 'Updated {role} access for {email}.', confirmDeactivate: 'Deactivate {email}? They will be signed out and unable to sign in until reactivated.',
  resetLinkReady: 'Reset link ready for {email}.', memberDeactivated: '{email} was deactivated.', memberReactivated: '{email} was reactivated.',
  roomCatalogue: 'Room catalogue', roomCatalogueIntro: 'Reports can only be filed for salles listed here. Add ranges like 101-120 in one step.', addRooms: 'Add or update salles',
  salleNumbers: 'Salle numbers', salleNumbersHint: 'Separate with commas. Ranges such as 101-120 are expanded.', buildingPlaceholder: 'e.g. Bloc A', floor: 'Floor', roomLabel: 'Label',
  roomLabelPlaceholder: 'e.g. Biomedical lab', availableForReports: 'Available for new reports', saveRooms: 'Save salles', salles: 'Salles', searchRooms: 'Search salles',
  noBuilding: 'No building', floorN: 'Floor {n}', unavailable: 'Unavailable', openCount: '{n} open', disable: 'Disable', enable: 'Enable',
  noCatalogue: 'No salles yet', noCatalogueDetail: 'Add the institute’s salles so members can report problems.', roomsSaved: '{n} salle(s) saved.',
  preferences: 'Preferences', name: 'Name', languageHint: 'Also used for the emails UniFix sends you.', emailNotifications: 'Email me about my reports and assignments',
  emailNotificationsHint: 'New assignments, status changes, comments and overdue alerts.', emailUnavailable: 'Email notifications are not configured on this server.',
  save: 'Save', saved: 'Saved.', changePassword: 'Change password', currentPassword: 'Current password', newPassword: 'New password', confirmPassword: 'Confirm new password',
  passwordRule: 'Use 12–128 characters.', updatePassword: 'Update password', passwordSignsOut: 'Other devices will be signed out.', passwordsDiffer: 'The new passwords do not match.',
  passwordChanged: 'Password changed. Other devices were signed out.', signedOut: 'You have signed out.', accessRequired: 'Workspace access required',
  accessRequiredDetail: 'Ask your UniFix administrator to check the role assigned to your email.', loadFailed: 'Your workspace could not load',
  loadFailedDetail: 'Check your connection and try loading the workspace again.', tryAgain: 'Try again', workspaceUpdated: 'Workspace updated.',
  sessionExpired: 'Your session expired. Please sign in again.', offlineBanner: 'You are offline. Reports you start are saved as drafts on this device.',
  close: 'Close', optional: 'optional', addPhotos: 'Add photos', photoHint: 'JPG, PNG or WebP · up to {n} photos', selectedPhotos: 'Selected photos', removePhoto: 'Remove {name}',
  photos: 'Photos', photoType: 'Choose a JPG, PNG or WebP image.', photoTooLarge: 'Choose a smaller photo.', photoUnreadable: 'This photo could not be read. Choose a different image.',
  reportProblem: 'Report a problem', reportProblemIntro: 'Tell the maintenance team what needs attention.', draftRestored: 'Your unsent draft was restored.', discardDraft: 'Discard draft',
  noRoomsAvailable: 'No salles are available yet. Ask the administration to add them to the room catalogue.', salleNumber: 'Salle number', sallePlaceholder: 'e.g. 012',
  selectCategory: 'Select a category', reportTitle: 'Report title', titlePlaceholder: 'e.g. Projector won’t turn on', description: 'Description',
  descriptionPlaceholder: 'What happened? Include details that will help the technician.', cancel: 'Cancel', submitReport: 'Submit report', submitting: 'Submitting…',
  salle: 'Salle {n}', roomNotInCatalogue: 'This salle is not in the room catalogue.', alreadyReported: 'Already reported in this salle ({n})',
  alreadyReportedHint: 'If one of these is your problem, follow it instead of filing a new report — you will be kept informed.', sameCategory: 'same category',
  yourReport: 'Your report', following: 'Following', sameProblem: 'Same problem', draftSaved: 'Draft saved', completeFields: 'Complete the required fields.',
  offlineDraft: 'You are offline. Your report is saved as a draft — submit it when you are back online.',
  specialistIn: '{c} specialist', openJobs: '{n} open jobs', suggestedSpecialist: 'Suggested: {name} — {c} specialist with {n} open job(s).', suggestedWorkload: 'Suggested: {name} — no free {c} specialist, lightest workload ({n} open job(s)).', noTechnicians: 'No active technicians yet.',
  chooseTechnician: 'Choose technician', reviewReport: 'Review report', assignRepair: 'Assign repair', rejectReport: 'Reject report', rejectionReason: 'Reason for rejection',
  rejectionPlaceholder: 'Explain the decision to the reporter', confirmRejection: 'Confirm rejection', backToAssignment: 'Back to assignment', manageRepair: 'Manage repair',
  reassign: 'Reassign', changePriority: 'Change priority', returnToQueue: 'Return to queue', unassignReason: 'Reason', repairProgress: 'Repair progress', startRepair: 'Start repair',
  completeRepair: 'Complete repair', repairNote: 'Repair note', repairNotePlaceholder: 'Describe the fix and the result', markResolved: 'Mark as resolved',
  youFollow: 'You follow this report because you are affected too.', stopFollowing: 'Stop following', photosBefore: 'Reported photos', photosAfter: 'After repair',
  enlargePhoto: 'Enlarge photo', photoBeforeAlt: 'Photo attached to the report', photoAfterAlt: 'Photo taken after the repair', reportedBy: 'Reported by', unassigned: 'Unassigned',
  target: 'Target', reportedOn: 'Reported {date}', history: 'Report history', addComment: 'Add a comment', commentPlaceholder: 'Share an update on this repair', postComment: 'Post comment',
  reportDetails: 'Report details', loadingReport: 'Loading report…',
  welcomeBack: 'Welcome back', activateTitle: 'Activate your account', resetTitle: 'Choose a new password', forgotTitle: 'Forgot your password?',
  loginIntro: 'Sign in to your ISTMT maintenance workspace.', activateIntro: 'Set up your UniFix sign-in details.', resetIntro: 'Choose a new password for your UniFix account.',
  forgotIntro: 'Enter your email and we will send you a reset link.', password: 'Password', signIn: 'Sign in', activateAccount: 'Activate account', savePassword: 'Save password',
  sendResetLink: 'Send reset link', forgotPassword: 'Forgot password?', newToUnifix: 'New to UniFix? Use the invitation link from your administrator.',
  alreadyActivated: 'Already activated? Sign in', backToSignIn: 'Back to sign in', openFullInvitation: 'Open the full invitation link sent by your administrator.',
  openFullReset: 'Open the full reset link from your email or administrator.', pleaseWait: 'Please wait…',
  resetSent: 'If an account exists for this email, a reset link is on its way. It expires in 1 hour.',
  analyticsIntro: 'Volumes, response times and workload across the institute.', period: 'Period', last30: 'Last 30 days', last90: 'Last 90 days', last365: 'Last 12 months', allTime: 'All time',
  loadingAnalytics: 'Loading analytics…', keyFigures: 'Key figures', totalReports: 'Reports', periodNote: 'in the selected period', overdueNote: 'past their target now',
  avgResolution: 'Average resolution', medianValue: 'median {v}', avgAssign: 'Average time to assign', reviewTarget: 'target {v}', slaCompliance: 'Resolved on target',
  slaTargets: 'High {high} · Medium {medium} · Low {low}', monthlyTrend: 'Submitted and resolved per month', submittedSeries: 'Submitted', resolvedSeries: 'Resolved',
  monthlyChartLabel: 'Reports submitted and resolved per month over the last 12 months', showTable: 'Show data table', month: 'Month', byCategory: 'Reports by category',
  topRooms: 'Salles with the most reports', technicianWorkload: 'Technician workload', openAvg: '{open} open · avg {avg}', noData: 'No reports in this period.',
  hoursShort: '{n} h', daysShort: '{n} days',
};

const fr = {
  overview: 'Vue d’ensemble', analytics: 'Statistiques', rooms: 'Salles', manageAccess: 'Gérer les accès', myAccount: 'Mon compte', signOut: 'Se déconnecter', language: 'Langue',
  adminLabel: 'Administration', adminTitle: 'Suivi de la maintenance', adminDescription: 'Examinez les signalements, assignez les techniciens et suivez les réparations.',
  reportQueue: 'File des signalements', allReports: 'Tous les signalements', recentActivity: 'Activité récente', adminEmpty: 'Aucun signalement en attente', adminEmptyDetail: 'Les nouveaux signalements des étudiants et des professeurs apparaîtront ici.',
  professorLabel: 'Espace enseignant', professorTitle: 'Support des salles de cours', professorDescription: 'Signalez un problème en salle et suivez les réparations de vos salles d’enseignement.',
  reportRoomIssue: 'Signaler un problème de salle', teachingReports: 'Signalements des salles', allMyReports: 'Tous mes signalements', myTeachingRooms: 'Mes salles',
  professorEmpty: 'Aucun signalement pour le moment', professorEmptyDetail: 'Signalez un problème avec un numéro de salle pour suivre sa réparation.',
  studentLabel: 'Espace étudiant', studentTitle: 'Mon guichet maintenance', studentDescription: 'Signalez un problème dans une salle ou sur un équipement et suivez la réparation ici.',
  reportIssue: 'Signaler un problème', myReports: 'Mes signalements', recentUpdates: 'Dernières mises à jour', studentEmpty: 'Votre premier signalement commence ici', studentEmptyDetail: 'Indiquez un numéro de salle et une courte description pour signaler un problème.',
  technicianLabel: 'Espace technicien', technicianTitle: 'Atelier de réparation', technicianDescription: 'Trouvez votre prochaine intervention, mettez à jour le travail en cours et consignez les réparations terminées.',
  viewAssignments: 'Voir mes interventions', myAssignments: 'Mes interventions', allAssignments: 'Toutes les interventions', workInProgress: 'Travaux en cours',
  technicianEmpty: 'Aucune intervention assignée', technicianEmptyDetail: 'Les interventions apparaîtront ici lorsque l’administration vous les assignera.',
  awaitingReview: 'À examiner', activeRepairs: 'Réparations en cours', overdueCount: 'En retard', resolvedCount: 'Résolus', roomsReported: 'Salles signalées', openIssues: 'Problèmes ouverts',
  reportsSubmitted: 'Signalements envoyés', openReports: 'Signalements ouverts', readyToStart: 'À démarrer', inProgressCount: 'En cours', workspaceStats: 'Statistiques de l’espace',
  noMatches: 'Aucun signalement correspondant', noMatchesDetail: 'Essayez une autre recherche ou un autre filtre.', clearFilters: 'Effacer les filtres', resultCount: '{n} sur {total} signalements',
  searchPlaceholder: 'Rechercher', searchLabel: 'Rechercher par titre, salle, bâtiment, catégorie ou référence', status: 'Statut', allStatuses: 'Tous les statuts',
  sortBy: 'Trier par', sortNewest: 'Plus récents', sortOldest: 'Plus anciens', sortPriority: 'Priorité la plus haute', sortDue: 'Échéance la plus proche',
  moreFilters: 'Plus de filtres', category: 'Catégorie', allCategories: 'Toutes les catégories', priority: 'Priorité', allPriorities: 'Toutes les priorités', building: 'Bâtiment', allBuildings: 'Tous les bâtiments',
  technician: 'Technicien', allTechnicians: 'Tous les techniciens', from: 'Du', to: 'Au', overdueOnly: 'En retard uniquement',
  priorityLabel: 'Priorité {p}', dueIn: 'Échéance {when}', overdue: 'En retard', overdueSince: 'Délai dépassé {when}', alsoAffectedCount: '{n} autre(s) concerné(s)', alsoAffected: 'Aussi concernés', peopleCount: '{n} personne(s)',
  openOfTotal: '{open} ouvert(s) · {total} au total', noRooms: 'Aucune salle à afficher', noRoomsDetail: 'Vos salles apparaissent ici après un premier signalement.',
  noInProgress: 'Aucune réparation en cours', noInProgressDetail: 'Démarrez une intervention assignée pour la voir ici.', noActivity: 'Aucune activité', noActivityDetail: 'Les mises à jour et notes de réparation apparaîtront ici.',
  evSubmitted: 'Signalement envoyé.', evAssigned: 'Assigné à {name} avec une priorité {p}.', evReassigned: 'Réassigné de {from} à {name} avec une priorité {p}.', evUnassigned: 'Renvoyé dans la file d’examen.',
  evPriority: 'Priorité changée en {p}.', evRejected: 'Signalement rejeté.', evStarted: 'Réparation commencée.', evResolved: 'Réparation terminée.', evFollowed: 'Également concerné(e) par ce problème.',
  administration: 'Administration', manageAccessIntro: 'Invitez des membres, définissez les spécialités des techniciens, réinitialisez les mots de passe et désactivez des comptes.', memberAccess: 'Accès des membres',
  email: 'Adresse email', role: 'Rôle', chooseRole: 'Choisir un rôle', allRoles: 'Tous les rôles', specialties: 'Spécialités', specialtiesHint: 'Utilisées pour suggérer le bon technicien selon la catégorie.',
  saveAccess: 'Enregistrer l’accès', activationLink: 'Lien d’activation à usage unique', activationHelp: 'Envoyez ce lien en privé au membre invité. Il expire dans 24 heures.',
  resetLinkLabel: 'Lien de réinitialisation à usage unique', resetLinkHelp: 'Envoyez ce lien en privé au membre. Il expire dans 1 heure.', linkEmailed: 'Envoyé par email à {email}. Vous pouvez aussi copier le lien ci-dessous.',
  copyLink: 'Copier le lien', linkCopied: 'Lien copié.', linkSelected: 'Le lien est sélectionné. Utilisez la commande Copier de votre appareil.', members: 'Membres', searchMembers: 'Rechercher un membre',
  awaitingActivation: 'En attente d’activation', deactivated: 'Désactivé', edit: 'Modifier', resetLink: 'Lien de réinitialisation', deactivate: 'Désactiver', reactivate: 'Réactiver',
  noMembers: 'Aucun membre', noMembersDetail: 'Les rôles enregistrés apparaîtront ici.', invitationEmailed: 'Invitation envoyée par email à {email}.', invitationReady: 'Invitation prête pour {email}.',
  accessUpdated: 'Accès {role} mis à jour pour {email}.', confirmDeactivate: 'Désactiver {email} ? Le membre sera déconnecté et ne pourra plus se connecter jusqu’à sa réactivation.',
  resetLinkReady: 'Lien de réinitialisation prêt pour {email}.', memberDeactivated: '{email} a été désactivé.', memberReactivated: '{email} a été réactivé.',
  roomCatalogue: 'Catalogue des salles', roomCatalogueIntro: 'Les signalements ne peuvent concerner que les salles listées ici. Ajoutez des plages comme 101-120 en une fois.', addRooms: 'Ajouter ou modifier des salles',
  salleNumbers: 'Numéros de salle', salleNumbersHint: 'Séparez par des virgules. Les plages comme 101-120 sont développées.', buildingPlaceholder: 'ex. Bloc A', floor: 'Étage', roomLabel: 'Libellé',
  roomLabelPlaceholder: 'ex. Labo biomédical', availableForReports: 'Disponible pour les nouveaux signalements', saveRooms: 'Enregistrer les salles', salles: 'Salles', searchRooms: 'Rechercher une salle',
  noBuilding: 'Sans bâtiment', floorN: 'Étage {n}', unavailable: 'Indisponible', openCount: '{n} ouvert(s)', disable: 'Désactiver', enable: 'Activer',
  noCatalogue: 'Aucune salle', noCatalogueDetail: 'Ajoutez les salles de l’institut pour que les membres puissent signaler des problèmes.', roomsSaved: '{n} salle(s) enregistrée(s).',
  preferences: 'Préférences', name: 'Nom', languageHint: 'Utilisée aussi pour les emails envoyés par UniFix.', emailNotifications: 'M’informer par email de mes signalements et interventions',
  emailNotificationsHint: 'Nouvelles interventions, changements de statut, commentaires et alertes de retard.', emailUnavailable: 'Les notifications par email ne sont pas configurées sur ce serveur.',
  save: 'Enregistrer', saved: 'Enregistré.', changePassword: 'Changer le mot de passe', currentPassword: 'Mot de passe actuel', newPassword: 'Nouveau mot de passe', confirmPassword: 'Confirmer le nouveau mot de passe',
  passwordRule: 'Entre 12 et 128 caractères.', updatePassword: 'Mettre à jour', passwordSignsOut: 'Vos autres appareils seront déconnectés.', passwordsDiffer: 'Les nouveaux mots de passe ne correspondent pas.',
  passwordChanged: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.', signedOut: 'Vous êtes déconnecté(e).', accessRequired: 'Accès à l’espace requis',
  accessRequiredDetail: 'Demandez à l’administrateur UniFix de vérifier le rôle associé à votre email.', loadFailed: 'Impossible de charger votre espace',
  loadFailedDetail: 'Vérifiez votre connexion et réessayez.', tryAgain: 'Réessayer', workspaceUpdated: 'Espace mis à jour.',
  sessionExpired: 'Votre session a expiré. Veuillez vous reconnecter.', offlineBanner: 'Vous êtes hors ligne. Les signalements commencés sont gardés en brouillon sur cet appareil.',
  close: 'Fermer', optional: 'facultatif', addPhotos: 'Ajouter des photos', photoHint: 'JPG, PNG ou WebP · jusqu’à {n} photos', selectedPhotos: 'Photos sélectionnées', removePhoto: 'Retirer {name}',
  photos: 'Photos', photoType: 'Choisissez une image JPG, PNG ou WebP.', photoTooLarge: 'Choisissez une photo plus petite.', photoUnreadable: 'Cette photo est illisible. Choisissez une autre image.',
  reportProblem: 'Signaler un problème', reportProblemIntro: 'Dites à l’équipe de maintenance ce qui doit être réparé.', draftRestored: 'Votre brouillon non envoyé a été restauré.', discardDraft: 'Supprimer le brouillon',
  noRoomsAvailable: 'Aucune salle n’est encore disponible. Demandez à l’administration de les ajouter au catalogue.', salleNumber: 'Numéro de salle', sallePlaceholder: 'ex. 012',
  selectCategory: 'Choisir une catégorie', reportTitle: 'Titre', titlePlaceholder: 'ex. Le projecteur ne s’allume pas', description: 'Description',
  descriptionPlaceholder: 'Que s’est-il passé ? Ajoutez les détails utiles au technicien.', cancel: 'Annuler', submitReport: 'Envoyer', submitting: 'Envoi…',
  salle: 'Salle {n}', roomNotInCatalogue: 'Cette salle n’est pas dans le catalogue.', alreadyReported: 'Déjà signalé dans cette salle ({n})',
  alreadyReportedHint: 'Si l’un de ces signalements correspond à votre problème, suivez-le au lieu d’en créer un nouveau — vous serez tenu(e) informé(e).', sameCategory: 'même catégorie',
  yourReport: 'Votre signalement', following: 'Suivi', sameProblem: 'Même problème', draftSaved: 'Brouillon enregistré', completeFields: 'Remplissez les champs obligatoires.',
  offlineDraft: 'Vous êtes hors ligne. Votre signalement est gardé en brouillon — envoyez-le une fois reconnecté(e).',
  specialistIn: 'spécialiste {c}', openJobs: '{n} intervention(s) en cours', suggestedSpecialist: 'Suggestion : {name} — spécialiste {c}, {n} intervention(s) en cours.', suggestedWorkload: 'Suggestion : {name} — aucun spécialiste {c} disponible, charge la plus faible ({n} en cours).', noTechnicians: 'Aucun technicien actif.',
  chooseTechnician: 'Choisir un technicien', reviewReport: 'Examiner le signalement', assignRepair: 'Assigner', rejectReport: 'Rejeter', rejectionReason: 'Motif du rejet',
  rejectionPlaceholder: 'Expliquez la décision à l’auteur du signalement', confirmRejection: 'Confirmer le rejet', backToAssignment: 'Retour à l’assignation', manageRepair: 'Gérer l’intervention',
  reassign: 'Réassigner', changePriority: 'Changer la priorité', returnToQueue: 'Renvoyer en file', unassignReason: 'Motif', repairProgress: 'Avancement', startRepair: 'Démarrer la réparation',
  completeRepair: 'Terminer la réparation', repairNote: 'Note de réparation', repairNotePlaceholder: 'Décrivez la réparation et le résultat', markResolved: 'Marquer comme résolu',
  youFollow: 'Vous suivez ce signalement car vous êtes aussi concerné(e).', stopFollowing: 'Ne plus suivre', photosBefore: 'Photos du signalement', photosAfter: 'Après réparation',
  enlargePhoto: 'Agrandir la photo', photoBeforeAlt: 'Photo jointe au signalement', photoAfterAlt: 'Photo prise après la réparation', reportedBy: 'Signalé par', unassigned: 'Non assigné',
  target: 'Échéance', reportedOn: 'Signalé le {date}', history: 'Historique', addComment: 'Ajouter un commentaire', commentPlaceholder: 'Partagez une mise à jour', postComment: 'Publier',
  reportDetails: 'Détails du signalement', loadingReport: 'Chargement…',
  welcomeBack: 'Bon retour', activateTitle: 'Activez votre compte', resetTitle: 'Choisissez un nouveau mot de passe', forgotTitle: 'Mot de passe oublié ?',
  loginIntro: 'Connectez-vous à votre espace maintenance ISTMT.', activateIntro: 'Définissez vos identifiants UniFix.', resetIntro: 'Choisissez un nouveau mot de passe pour votre compte UniFix.',
  forgotIntro: 'Saisissez votre email, nous vous enverrons un lien de réinitialisation.', password: 'Mot de passe', signIn: 'Se connecter', activateAccount: 'Activer le compte', savePassword: 'Enregistrer',
  sendResetLink: 'Envoyer le lien', forgotPassword: 'Mot de passe oublié ?', newToUnifix: 'Nouveau sur UniFix ? Utilisez le lien d’invitation de votre administrateur.',
  alreadyActivated: 'Déjà activé ? Se connecter', backToSignIn: 'Retour à la connexion', openFullInvitation: 'Ouvrez le lien d’invitation complet envoyé par votre administrateur.',
  openFullReset: 'Ouvrez le lien de réinitialisation complet reçu par email ou de l’administrateur.', pleaseWait: 'Veuillez patienter…',
  resetSent: 'Si un compte existe pour cet email, un lien de réinitialisation est en route. Il expire dans 1 heure.',
  analyticsIntro: 'Volumes, délais et charge de travail dans l’institut.', period: 'Période', last30: '30 derniers jours', last90: '90 derniers jours', last365: '12 derniers mois', allTime: 'Depuis le début',
  loadingAnalytics: 'Chargement des statistiques…', keyFigures: 'Chiffres clés', totalReports: 'Signalements', periodNote: 'sur la période', overdueNote: 'actuellement hors délai',
  avgResolution: 'Délai moyen de résolution', medianValue: 'médiane {v}', avgAssign: 'Délai moyen d’assignation', reviewTarget: 'objectif {v}', slaCompliance: 'Résolus dans les délais',
  slaTargets: 'Haute {high} · Moyenne {medium} · Basse {low}', monthlyTrend: 'Signalés et résolus par mois', submittedSeries: 'Signalés', resolvedSeries: 'Résolus',
  monthlyChartLabel: 'Signalements envoyés et résolus par mois sur les 12 derniers mois', showTable: 'Afficher le tableau', month: 'Mois', byCategory: 'Signalements par catégorie',
  topRooms: 'Salles les plus signalées', technicianWorkload: 'Charge des techniciens', openAvg: '{open} ouvert(s) · moy. {avg}', noData: 'Aucun signalement sur cette période.',
  hoursShort: '{n} h', daysShort: '{n} j',
};

const ar = {
  overview: 'نظرة عامة', analytics: 'الإحصائيات', rooms: 'القاعات', manageAccess: 'إدارة الحسابات', myAccount: 'حسابي', signOut: 'تسجيل الخروج', language: 'اللغة',
  adminLabel: 'الإدارة', adminTitle: 'متابعة الصيانة', adminDescription: 'راجع البلاغات الواردة، أسند التقنيين وتابع الإصلاحات.',
  reportQueue: 'قائمة البلاغات', allReports: 'كل البلاغات', recentActivity: 'آخر النشاطات', adminEmpty: 'لا توجد بلاغات في الانتظار', adminEmptyDetail: 'ستظهر هنا البلاغات الجديدة من الطلبة والأساتذة.',
  professorLabel: 'فضاء الأستاذ', professorTitle: 'دعم قاعات التدريس', professorDescription: 'أبلغ عن مشكل في القاعة وتابع إصلاحات قاعات التدريس الخاصة بك.',
  reportRoomIssue: 'الإبلاغ عن مشكل في قاعة', teachingReports: 'بلاغات القاعات', allMyReports: 'كل بلاغاتي', myTeachingRooms: 'قاعاتي',
  professorEmpty: 'لا توجد بلاغات بعد', professorEmptyDetail: 'أرسل بلاغًا برقم القاعة لمتابعة إصلاحه.',
  studentLabel: 'فضاء الطالب', studentTitle: 'مكتب الصيانة', studentDescription: 'أبلغ عن مشكل في قاعة أو في تجهيزاتها وتابع الإصلاح هنا.',
  reportIssue: 'الإبلاغ عن مشكل', myReports: 'بلاغاتي', recentUpdates: 'آخر التحديثات', studentEmpty: 'ابدأ بلاغك الأول من هنا', studentEmptyDetail: 'أضف رقم القاعة ووصفًا قصيرًا للإبلاغ عن مشكل.',
  technicianLabel: 'فضاء التقني', technicianTitle: 'ورشة الإصلاح', technicianDescription: 'اعثر على تدخلك القادم، حدّث الأشغال الجارية وسجّل الإصلاحات المنجزة.',
  viewAssignments: 'عرض التدخلات', myAssignments: 'تدخلاتي', allAssignments: 'كل التدخلات', workInProgress: 'أشغال جارية',
  technicianEmpty: 'لا توجد تدخلات مُسنَدة', technicianEmptyDetail: 'ستظهر التدخلات هنا عندما تسندها إليك الإدارة.',
  awaitingReview: 'في انتظار المراجعة', activeRepairs: 'إصلاحات جارية', overdueCount: 'متأخرة', resolvedCount: 'تم إصلاحها', roomsReported: 'قاعات مُبلَّغ عنها', openIssues: 'مشاكل مفتوحة',
  reportsSubmitted: 'بلاغات مُرسَلة', openReports: 'بلاغات مفتوحة', readyToStart: 'جاهزة للبدء', inProgressCount: 'قيد الإنجاز', workspaceStats: 'إحصائيات الفضاء',
  noMatches: 'لا توجد بلاغات مطابقة', noMatchesDetail: 'جرّب بحثًا أو تصفية أخرى.', clearFilters: 'مسح التصفية', resultCount: '{n} من {total} بلاغ',
  searchPlaceholder: 'بحث', searchLabel: 'البحث بالعنوان أو القاعة أو المبنى أو الصنف أو المرجع', status: 'الحالة', allStatuses: 'كل الحالات',
  sortBy: 'ترتيب حسب', sortNewest: 'الأحدث أولًا', sortOldest: 'الأقدم أولًا', sortPriority: 'الأولوية الأعلى', sortDue: 'الأجل الأقرب',
  moreFilters: 'تصفية إضافية', category: 'الصنف', allCategories: 'كل الأصناف', priority: 'الأولوية', allPriorities: 'كل الأولويات', building: 'المبنى', allBuildings: 'كل المباني',
  technician: 'التقني', allTechnicians: 'كل التقنيين', from: 'من', to: 'إلى', overdueOnly: 'المتأخرة فقط',
  priorityLabel: 'أولوية {p}', dueIn: 'الأجل {when}', overdue: 'متأخر', overdueSince: 'تجاوز الأجل {when}', alsoAffectedCount: '{n} معنيون أيضًا', alsoAffected: 'معنيون أيضًا', peopleCount: '{n} أشخاص',
  openOfTotal: '{open} مفتوحة · {total} في المجموع', noRooms: 'لا توجد قاعات', noRoomsDetail: 'تظهر قاعاتك هنا بعد أول بلاغ.',
  noInProgress: 'لا توجد إصلاحات جارية', noInProgressDetail: 'ابدأ تدخلًا مُسنَدًا ليظهر هنا.', noActivity: 'لا يوجد نشاط', noActivityDetail: 'ستظهر هنا التحديثات وملاحظات الإصلاح.',
  evSubmitted: 'تم إرسال البلاغ.', evAssigned: 'أُسنِد إلى {name} بأولوية {p}.', evReassigned: 'أُعيد إسناده من {from} إلى {name} بأولوية {p}.', evUnassigned: 'أُعيد إلى قائمة المراجعة.',
  evPriority: 'تغيّرت الأولوية إلى {p}.', evRejected: 'تم رفض البلاغ.', evStarted: 'بدأ الإصلاح.', evResolved: 'اكتمل الإصلاح.', evFollowed: 'معنيّ أيضًا بهذا المشكل.',
  administration: 'الإدارة', manageAccessIntro: 'ادعُ الأعضاء، حدّد تخصصات التقنيين، أعد تعيين كلمات المرور وعطّل الحسابات.', memberAccess: 'حسابات الأعضاء',
  email: 'البريد الإلكتروني', role: 'الدور', chooseRole: 'اختر دورًا', allRoles: 'كل الأدوار', specialties: 'التخصصات', specialtiesHint: 'تُستعمل لاقتراح التقني المناسب حسب صنف البلاغ.',
  saveAccess: 'حفظ', activationLink: 'رابط التفعيل (استعمال واحد)', activationHelp: 'أرسل هذا الرابط بشكل خاص إلى العضو المدعو. ينتهي بعد 24 ساعة.',
  resetLinkLabel: 'رابط إعادة تعيين كلمة المرور', resetLinkHelp: 'أرسل هذا الرابط بشكل خاص إلى العضو. ينتهي بعد ساعة.', linkEmailed: 'أُرسل إلى {email}. يمكنك أيضًا نسخ الرابط أدناه.',
  copyLink: 'نسخ الرابط', linkCopied: 'تم نسخ الرابط.', linkSelected: 'الرابط محدد. استعمل أمر النسخ في جهازك.', members: 'الأعضاء', searchMembers: 'البحث عن عضو',
  awaitingActivation: 'في انتظار التفعيل', deactivated: 'مُعطَّل', edit: 'تعديل', resetLink: 'رابط إعادة التعيين', deactivate: 'تعطيل', reactivate: 'إعادة التفعيل',
  noMembers: 'لا يوجد أعضاء', noMembersDetail: 'ستظهر الأدوار المحفوظة هنا.', invitationEmailed: 'أُرسلت الدعوة إلى {email}.', invitationReady: 'الدعوة جاهزة لـ {email}.',
  accessUpdated: 'تم تحديث دور {role} لـ {email}.', confirmDeactivate: 'تعطيل {email}؟ سيتم تسجيل خروجه ولن يتمكن من الدخول حتى إعادة التفعيل.',
  resetLinkReady: 'رابط إعادة التعيين جاهز لـ {email}.', memberDeactivated: 'تم تعطيل {email}.', memberReactivated: 'تمت إعادة تفعيل {email}.',
  roomCatalogue: 'دليل القاعات', roomCatalogueIntro: 'لا يمكن الإبلاغ إلا عن القاعات المدرجة هنا. أضف نطاقات مثل 101-120 دفعة واحدة.', addRooms: 'إضافة أو تعديل قاعات',
  salleNumbers: 'أرقام القاعات', salleNumbersHint: 'افصل بفواصل. النطاقات مثل 101-120 تُوسَّع تلقائيًا.', buildingPlaceholder: 'مثال: الجناح أ', floor: 'الطابق', roomLabel: 'التسمية',
  roomLabelPlaceholder: 'مثال: مخبر الهندسة الطبية', availableForReports: 'متاحة للبلاغات الجديدة', saveRooms: 'حفظ القاعات', salles: 'القاعات', searchRooms: 'البحث عن قاعة',
  noBuilding: 'دون مبنى', floorN: 'الطابق {n}', unavailable: 'غير متاحة', openCount: '{n} مفتوحة', disable: 'تعطيل', enable: 'تفعيل',
  noCatalogue: 'لا توجد قاعات بعد', noCatalogueDetail: 'أضف قاعات المعهد ليتمكن الأعضاء من الإبلاغ عن المشاكل.', roomsSaved: 'تم حفظ {n} قاعة.',
  preferences: 'التفضيلات', name: 'الاسم', languageHint: 'تُستعمل أيضًا في الرسائل التي يرسلها UniFix.', emailNotifications: 'أعلمني بالبريد عن بلاغاتي وتدخلاتي',
  emailNotificationsHint: 'التدخلات الجديدة، تغيّر الحالة، التعليقات وتنبيهات التأخير.', emailUnavailable: 'إشعارات البريد غير مفعّلة على هذا الخادم.',
  save: 'حفظ', saved: 'تم الحفظ.', changePassword: 'تغيير كلمة المرور', currentPassword: 'كلمة المرور الحالية', newPassword: 'كلمة المرور الجديدة', confirmPassword: 'تأكيد كلمة المرور الجديدة',
  passwordRule: 'من 12 إلى 128 حرفًا.', updatePassword: 'تحديث', passwordSignsOut: 'سيتم تسجيل الخروج من أجهزتك الأخرى.', passwordsDiffer: 'كلمتا المرور غير متطابقتين.',
  passwordChanged: 'تم تغيير كلمة المرور وتسجيل الخروج من الأجهزة الأخرى.', signedOut: 'تم تسجيل خروجك.', accessRequired: 'يلزم الحصول على صلاحية',
  accessRequiredDetail: 'اطلب من مسؤول UniFix التحقق من الدور المرتبط ببريدك.', loadFailed: 'تعذّر تحميل فضائك',
  loadFailedDetail: 'تحقق من اتصالك وأعد المحاولة.', tryAgain: 'إعادة المحاولة', workspaceUpdated: 'تم تحديث الفضاء.',
  sessionExpired: 'انتهت جلستك. يرجى تسجيل الدخول مجددًا.', offlineBanner: 'أنت غير متصل. تُحفظ البلاغات التي تبدؤها كمسودة على هذا الجهاز.',
  close: 'إغلاق', optional: 'اختياري', addPhotos: 'إضافة صور', photoHint: 'JPG أو PNG أو WebP · حتى {n} صور', selectedPhotos: 'الصور المختارة', removePhoto: 'إزالة {name}',
  photos: 'الصور', photoType: 'اختر صورة JPG أو PNG أو WebP.', photoTooLarge: 'اختر صورة أصغر.', photoUnreadable: 'تعذّرت قراءة هذه الصورة. اختر صورة أخرى.',
  reportProblem: 'الإبلاغ عن مشكل', reportProblemIntro: 'أخبر فريق الصيانة بما يحتاج إلى إصلاح.', draftRestored: 'تمت استعادة مسودتك غير المرسلة.', discardDraft: 'حذف المسودة',
  noRoomsAvailable: 'لا توجد قاعات متاحة بعد. اطلب من الإدارة إضافتها إلى الدليل.', salleNumber: 'رقم القاعة', sallePlaceholder: 'مثال: 012',
  selectCategory: 'اختر صنفًا', reportTitle: 'العنوان', titlePlaceholder: 'مثال: جهاز العرض لا يشتغل', description: 'الوصف',
  descriptionPlaceholder: 'ماذا حدث؟ أضف التفاصيل المفيدة للتقني.', cancel: 'إلغاء', submitReport: 'إرسال', submitting: 'جارٍ الإرسال…',
  salle: 'القاعة {n}', roomNotInCatalogue: 'هذه القاعة غير موجودة في الدليل.', alreadyReported: 'تم الإبلاغ مسبقًا في هذه القاعة ({n})',
  alreadyReportedHint: 'إذا كان أحد هذه البلاغات هو مشكلك، تابعه بدل إنشاء بلاغ جديد وستصلك المستجدات.', sameCategory: 'نفس الصنف',
  yourReport: 'بلاغك', following: 'متابَع', sameProblem: 'نفس المشكل', draftSaved: 'تم حفظ المسودة', completeFields: 'أكمل الحقول المطلوبة.',
  offlineDraft: 'أنت غير متصل. تم حفظ بلاغك كمسودة — أرسله عند عودة الاتصال.',
  specialistIn: 'مختص في {c}', openJobs: '{n} تدخلات جارية', suggestedSpecialist: 'مقترح: {name} — مختص في {c}، {n} تدخلات جارية.', suggestedWorkload: 'مقترح: {name} — لا يوجد مختص في {c}، أخف حجم عمل ({n} تدخلات جارية).', noTechnicians: 'لا يوجد تقنيون نشطون.',
  chooseTechnician: 'اختر تقنيًا', reviewReport: 'مراجعة البلاغ', assignRepair: 'إسناد', rejectReport: 'رفض', rejectionReason: 'سبب الرفض',
  rejectionPlaceholder: 'اشرح القرار لصاحب البلاغ', confirmRejection: 'تأكيد الرفض', backToAssignment: 'العودة إلى الإسناد', manageRepair: 'إدارة التدخل',
  reassign: 'إعادة الإسناد', changePriority: 'تغيير الأولوية', returnToQueue: 'إعادة إلى القائمة', unassignReason: 'السبب', repairProgress: 'تقدّم الإصلاح', startRepair: 'بدء الإصلاح',
  completeRepair: 'إنهاء الإصلاح', repairNote: 'ملاحظة الإصلاح', repairNotePlaceholder: 'صف الإصلاح والنتيجة', markResolved: 'تم الإصلاح',
  youFollow: 'أنت تتابع هذا البلاغ لأنك معنيّ به أيضًا.', stopFollowing: 'إيقاف المتابعة', photosBefore: 'صور البلاغ', photosAfter: 'بعد الإصلاح',
  enlargePhoto: 'تكبير الصورة', photoBeforeAlt: 'صورة مرفقة بالبلاغ', photoAfterAlt: 'صورة بعد الإصلاح', reportedBy: 'أبلغ عنه', unassigned: 'غير مُسنَد',
  target: 'الأجل', reportedOn: 'بتاريخ {date}', history: 'السجل', addComment: 'إضافة تعليق', commentPlaceholder: 'شارك تحديثًا', postComment: 'نشر',
  reportDetails: 'تفاصيل البلاغ', loadingReport: 'جارٍ التحميل…',
  welcomeBack: 'مرحبًا بعودتك', activateTitle: 'فعّل حسابك', resetTitle: 'اختر كلمة مرور جديدة', forgotTitle: 'نسيت كلمة المرور؟',
  loginIntro: 'سجّل الدخول إلى فضاء الصيانة.', activateIntro: 'حدّد بيانات الدخول إلى UniFix.', resetIntro: 'اختر كلمة مرور جديدة لحسابك.',
  forgotIntro: 'أدخل بريدك وسنرسل لك رابط إعادة التعيين.', password: 'كلمة المرور', signIn: 'تسجيل الدخول', activateAccount: 'تفعيل الحساب', savePassword: 'حفظ',
  sendResetLink: 'إرسال الرابط', forgotPassword: 'نسيت كلمة المرور؟', newToUnifix: 'جديد في UniFix؟ استعمل رابط الدعوة من المسؤول.',
  alreadyActivated: 'مفعّل مسبقًا؟ سجّل الدخول', backToSignIn: 'العودة إلى تسجيل الدخول', openFullInvitation: 'افتح رابط الدعوة كاملًا كما أرسله المسؤول.',
  openFullReset: 'افتح رابط إعادة التعيين كاملًا من بريدك أو من المسؤول.', pleaseWait: 'يرجى الانتظار…',
  resetSent: 'إذا كان هناك حساب بهذا البريد، فرابط إعادة التعيين في الطريق. ينتهي بعد ساعة.',
  analyticsIntro: 'الحجم والآجال وحجم العمل في المعهد.', period: 'الفترة', last30: 'آخر 30 يومًا', last90: 'آخر 90 يومًا', last365: 'آخر 12 شهرًا', allTime: 'منذ البداية',
  loadingAnalytics: 'جارٍ تحميل الإحصائيات…', keyFigures: 'أرقام رئيسية', totalReports: 'البلاغات', periodNote: 'خلال الفترة', overdueNote: 'تجاوزت الأجل حاليًا',
  avgResolution: 'متوسط مدة الإصلاح', medianValue: 'الوسيط {v}', avgAssign: 'متوسط مدة الإسناد', reviewTarget: 'الهدف {v}', slaCompliance: 'أُصلحت في الأجل',
  slaTargets: 'عالية {high} · متوسطة {medium} · منخفضة {low}', monthlyTrend: 'المُبلَّغ عنها والمُصلحة شهريًا', submittedSeries: 'مُبلَّغ عنها', resolvedSeries: 'مُصلحة',
  monthlyChartLabel: 'البلاغات المرسلة والمصلحة شهريًا خلال آخر 12 شهرًا', showTable: 'عرض الجدول', month: 'الشهر', byCategory: 'البلاغات حسب الصنف',
  topRooms: 'القاعات الأكثر بلاغات', technicianWorkload: 'حجم عمل التقنيين', openAvg: '{open} مفتوحة · المتوسط {avg}', noData: 'لا توجد بلاغات في هذه الفترة.',
  hoursShort: '{n} س', daysShort: '{n} يوم',
};

Object.assign(en, qualityEn, homeEn, { backHome: '← Home' });
Object.assign(fr, qualityFr, homeFr, { backHome: '← Accueil' });
Object.assign(ar, qualityAr, homeAr, { backHome: 'الرئيسية →' });
const dictionaries = { en, fr, ar };
export const hasKey = key => key in dictionaries[current] || key in en;

const values = {
  status: {
    fr: { Submitted: 'Soumis', Assigned: 'Assigné', 'In progress': 'En cours', Resolved: 'Résolu', Rejected: 'Rejeté' },
    ar: { Submitted: 'مُرسَل', Assigned: 'مُسنَد', 'In progress': 'قيد الإنجاز', Resolved: 'تم الإصلاح', Rejected: 'مرفوض' },
  },
  category: {
    fr: { Equipment: 'Équipement', Electrical: 'Électricité', Plumbing: 'Plomberie', 'IT & network': 'Informatique & réseau', Furniture: 'Mobilier', Other: 'Autre' },
    ar: { Equipment: 'معدات', Electrical: 'كهرباء', Plumbing: 'سباكة', 'IT & network': 'إعلامية وشبكات', Furniture: 'أثاث', Other: 'أخرى' },
  },
  role: {
    fr: { Administrator: 'Administrateur', Professor: 'Professeur', Student: 'Étudiant', Technician: 'Technicien' },
    ar: { Administrator: 'مسؤول', Professor: 'أستاذ', Student: 'طالب', Technician: 'تقني' },
  },
  priority: {
    fr: { Low: 'Basse', Medium: 'Moyenne', High: 'Haute' },
    ar: { Low: 'منخفضة', Medium: 'متوسطة', High: 'عالية' },
  },
};

// Server messages are English; translate the ones members commonly see.
const errors = {
  offline: { en: 'You are offline. Check your connection and try again.', fr: 'Vous êtes hors ligne. Vérifiez votre connexion et réessayez.', ar: 'أنت غير متصل. تحقق من اتصالك وأعد المحاولة.' },
  unreachable: { en: 'The UniFix service could not be reached. Check your connection and try again.', fr: 'Le service UniFix est injoignable. Vérifiez votre connexion et réessayez.', ar: 'تعذّر الوصول إلى خدمة UniFix. تحقق من اتصالك وأعد المحاولة.' },
  failed: { en: 'The request could not be completed. Please try again.', fr: 'La demande n’a pas pu aboutir. Veuillez réessayer.', ar: 'تعذّر إتمام الطلب. يرجى إعادة المحاولة.' },
  'Email or password is incorrect.': { fr: 'Email ou mot de passe incorrect.', ar: 'البريد أو كلمة المرور غير صحيحة.' },
  'Too many attempts. Try again in ten minutes.': { fr: 'Trop de tentatives. Réessayez dans dix minutes.', ar: 'محاولات كثيرة. أعد المحاولة بعد عشر دقائق.' },
  'This account has been deactivated. Contact the administrator.': { fr: 'Ce compte a été désactivé. Contactez l’administrateur.', ar: 'تم تعطيل هذا الحساب. اتصل بالمسؤول.' },
  'This invitation is invalid or has expired.': { fr: 'Cette invitation est invalide ou a expiré.', ar: 'هذه الدعوة غير صالحة أو منتهية.' },
  'This reset link is invalid or has expired.': { fr: 'Ce lien de réinitialisation est invalide ou a expiré.', ar: 'رابط إعادة التعيين غير صالح أو منتهٍ.' },
  'Choose a password between 12 and 128 characters.': { fr: 'Choisissez un mot de passe de 12 à 128 caractères.', ar: 'اختر كلمة مرور من 12 إلى 128 حرفًا.' },
  'Your current password is incorrect.': { fr: 'Votre mot de passe actuel est incorrect.', ar: 'كلمة المرور الحالية غير صحيحة.' },
  'Password reset by email is unavailable. Ask your administrator for a reset link.': { fr: 'La réinitialisation par email n’est pas disponible. Demandez un lien à votre administrateur.', ar: 'إعادة التعيين بالبريد غير متاحة. اطلب رابطًا من المسؤول.' },
  'Enter a valid email address.': { fr: 'Saisissez une adresse email valide.', ar: 'أدخل بريدًا إلكترونيًا صالحًا.' },
  'Choose a salle from the room catalogue.': { fr: 'Choisissez une salle du catalogue.', ar: 'اختر قاعة من الدليل.' },
  'Enter a salle number with one to six digits.': { fr: 'Saisissez un numéro de salle de 1 à 6 chiffres.', ar: 'أدخل رقم قاعة من رقم إلى ستة أرقام.' },
  'Choose a photo of 2 MB or less.': { fr: 'Choisissez une photo de 2 Mo maximum.', ar: 'اختر صورة لا تتجاوز 2 ميغابايت.' },
  'Choose up to 3 photos.': { fr: 'Choisissez au maximum 3 photos.', ar: 'اختر 3 صور كحد أقصى.' },
  'This action is unavailable in the current report state. Refresh the report.': { fr: 'Action impossible dans l’état actuel du signalement. Actualisez-le.', ar: 'هذا الإجراء غير متاح في الحالة الحالية للبلاغ. حدّث الصفحة.' },
  'Choose an active technician.': { fr: 'Choisissez un technicien actif.', ar: 'اختر تقنيًا نشطًا.' },
  'Choose a different technician.': { fr: 'Choisissez un autre technicien.', ar: 'اختر تقنيًا آخر.' },
  'Choose a different priority.': { fr: 'Choisissez une autre priorité.', ar: 'اختر أولوية أخرى.' },
  'Report unavailable.': { fr: 'Signalement indisponible.', ar: 'البلاغ غير متاح.' },
  'This report is already closed.': { fr: 'Ce signalement est déjà clôturé.', ar: 'هذا البلاغ مغلق مسبقًا.' },
  'You submitted this report.': { fr: 'Vous avez créé ce signalement.', ar: 'أنت صاحب هذا البلاغ.' },
  'Sign in to continue.': { fr: 'Connectez-vous pour continuer.', ar: 'سجّل الدخول للمتابعة.' },
  'Administrator access is required.': { fr: 'Accès administrateur requis.', ar: 'يلزم صلاحية المسؤول.' },
  'The administrator role is protected.': { fr: 'Le rôle administrateur est protégé.', ar: 'دور المسؤول محمي.' },
  'Reassign this technician’s open repairs before deactivating the account.': { fr: 'Réassignez les interventions ouvertes de ce technicien avant de désactiver le compte.', ar: 'أعد إسناد تدخلات هذا التقني المفتوحة قبل تعطيل الحساب.' },
  'Complete the assigned repairs before changing this technician’s role.': { fr: 'Terminez les interventions assignées avant de changer le rôle de ce technicien.', ar: 'أكمل التدخلات المُسنَدة قبل تغيير دور هذا التقني.' },
  'Enter salle numbers such as 101, 102 or 101-120.': { fr: 'Saisissez des numéros comme 101, 102 ou 101-120.', ar: 'أدخل أرقامًا مثل 101، 102 أو 101-120.' },
  'Choose a valid email and member role.': { fr: 'Choisissez un email et un rôle valides.', ar: 'اختر بريدًا ودورًا صالحين.' },
};

function initialLanguage() {
  try {
    const saved = localStorage.getItem('unifix-language');
    if (codes.includes(saved)) return saved;
  } catch { /* storage unavailable */ }
  const browser = (navigator.language || '').slice(0, 2);
  return codes.includes(browser) ? browser : 'fr';
}

let current = initialLanguage();
const listeners = new Set();

export const getLanguage = () => current;

export function applyLanguage() {
  document.documentElement.lang = current;
  document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
}

export function setLanguage(language, { silent = false } = {}) {
  if (!codes.includes(language)) return;
  const changed = language !== current;
  current = language;
  try { localStorage.setItem('unifix-language', language); } catch { /* storage unavailable */ }
  applyLanguage();
  if (changed && !silent) for (const listener of listeners) listener(language);
}

export function onLanguageChange(listener) { listeners.add(listener); }

export function t(key, vars) {
  let text = dictionaries[current][key] ?? en[key];
  if (text == null) {
    console.warn('Missing translation', key);
    text = key;
  }
  return vars ? text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '') : text;
}

const translateValue = group => value => values[group][current]?.[value] ?? value ?? '';
export const tStatus = translateValue('status');
export const tCategory = translateValue('category');
export const tRole = translateValue('role');
export const tPriority = translateValue('priority');

export function translateError(message) {
  const entry = errors[message];
  if (!entry) return message;
  return entry[current] ?? entry.en ?? message;
}
